import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { expect } from "@playwright/test";

import { test } from "./fixtures/browser";
import { ownerClient } from "./fixtures/owner-client";

// Generated synthetic credentials are deliberately excluded from test artifacts.
test.use({ trace: "off", screenshot: "off", video: "off" });

test("visitors cannot open Agent connections or make unauthenticated MCP requests", async ({
  page,
  request,
}) => {
  await page.goto("/agent-access");
  await expect(page).toHaveURL(/\/login/u);
  await expect(
    page.getByRole("heading", { name: "Agent connections" })
  ).toHaveCount(0);
  const response = await request.post("/api/mcp");
  expect(response.status()).toBe(401);
});

test("owner can read the Agent usage guide during setup and reopen it later", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  await ownerClient(context, baseURL);
  await page.goto("/agent-access");
  await page.getByRole("button", { name: "New connection" }).click();
  const form = page.getByRole("dialog", { name: "New connection" });
  await form
    .getByLabel("Name", { exact: true })
    .fill(`Guide ${crypto.randomUUID()}`);
  await form.getByRole("checkbox", { name: "Read", exact: true }).check();
  await form.getByRole("button", { name: "Create connection" }).click();

  const setup = page.getByRole("dialog", { name: "Setup instructions" });
  const trigger = setup.getByRole("button", { name: "Agent usage guide" });
  await trigger.press("Enter");
  const guide = page.getByRole("dialog", { name: "Agent usage guide" });
  await expect(
    guide.getByRole("heading", { name: "Agent usage guide" })
  ).toBeFocused();
  await expect(guide.getByText(/open_collection/u)).toBeVisible();
  await expect(guide.getByText(/verification scope/u)).toBeVisible();
  await expect(guide.getByText(/STALE_REVISION/u)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(setup.getByLabel("Connection credential")).toBeVisible();
  await setup.getByRole("button", { name: "Done" }).click();
  await expect(setup).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 500 });
  await page.getByRole("button", { name: "Agent usage guide" }).click();
  const failureHeading = guide.getByRole("heading", {
    name: "Handle incomplete results and failures",
    level: 3,
  });
  await failureHeading.scrollIntoViewIfNeeded();
  await expect(failureHeading).toBeInViewport();
  await expect(guide.getByRole("button", { name: "Close" })).toBeInViewport();
  await expect(page.getByLabel("Connection credential")).toHaveCount(0);
});

test("owner creates separate connections from navigation and changes live permissions", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  if (baseURL === undefined) {
    throw new Error("Missing baseURL");
  }
  await ownerClient(context, baseURL);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page
    .getByRole("link", { name: "Agent connections", exact: true })
    .click();
  await expect(page).toHaveURL(/\/agent-access$/u);
  await expect(
    page.getByRole("heading", { name: "Agent connections" })
  ).toBeVisible();
  const suffix = crypto.randomUUID();
  const codex = `Codex ${suffix}`;
  const claude = `Claude Code ${suffix}`;
  const create = async (
    name: string,
    read: boolean,
    createAllowed: boolean,
    client: "Codex" | "Claude Code"
  ) => {
    await page.getByRole("button", { name: "New connection" }).click();
    const dialog = page.getByRole("dialog", {
      name: /^(?:New connection|Setup instructions)$/u,
    });
    await dialog.getByLabel("Name", { exact: true }).fill(name);
    const readBox = dialog.getByRole("checkbox", { name: "Read", exact: true });
    const createBox = dialog.getByRole("checkbox", {
      name: "Create",
      exact: true,
    });
    await readBox.setChecked(read);
    await createBox.setChecked(createAllowed);
    const release = Promise.withResolvers<undefined>();
    const started = Promise.withResolvers<undefined>();
    await page.route("**/api/rpc/agentAccess/create", async (route) => {
      started.resolve(undefined);
      await release.promise;
      await route.continue();
    });
    try {
      await dialog.getByRole("button", { name: "Create connection" }).click();
      await started.promise;
      await expect(
        dialog.getByRole("button", { name: "Creating…" })
      ).toBeDisabled();
    } finally {
      release.resolve(undefined);
    }
    await expect(
      dialog.getByRole("heading", { name: "Setup instructions" })
    ).toBeVisible();
    await page.unroute("**/api/rpc/agentAccess/create");
    await expect(
      dialog.getByText("only when explicitly requested by the user", {
        exact: false,
      })
    ).toBeVisible();
    const tab = dialog.getByRole("tab", { name: client, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    const panel = dialog.getByRole("tabpanel", { name: client, exact: true });
    const credentialInput = dialog.getByLabel("Connection credential");
    await expect(credentialInput).toHaveAttribute("type", "password");
    await dialog.getByRole("button", { name: "Show credential" }).click();
    await expect(credentialInput).toHaveAttribute("type", "text");
    await dialog.getByRole("button", { name: "Hide credential" }).click();
    await expect(credentialInput).toHaveAttribute("type", "password");
    const credential = await credentialInput.inputValue();
    expect(credential.length).toBeGreaterThan(32);
    await panel.getByRole("button", { name: "Copy setup command" }).click();
    const clientFlag =
      client === "Codex" ? "--bearer-token-env-var" : "add-json";
    const otherFlag =
      client === "Codex" ? "add-json" : "--bearer-token-env-var";
    await expect
      .poll(async () => {
        const command = await page.evaluate(
          async () => await navigator.clipboard.readText()
        );
        return (
          command.includes(`${baseURL}/api/mcp`) &&
          command.includes(clientFlag) &&
          !command.includes(otherFlag) &&
          !command.includes(credential)
        );
      })
      .toBe(true);
    await dialog.getByRole("button", { name: "Copy credential" }).click();
    await expect
      .poll(async () => {
        const copied = await page.evaluate(
          async () => await navigator.clipboard.readText()
        );
        return copied === credential;
      })
      .toBe(true);
    await page.evaluate(async () => {
      await navigator.clipboard.writeText("");
    });
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog).toHaveCount(0);
    return credential;
  };
  const codexKey = await create(codex, true, false, "Codex");
  const claudeKey = await create(claude, false, true, "Claude Code");
  expect(codexKey !== claudeKey).toBe(true);
  await page.reload();
  const row = (name: string) =>
    page.getByRole("listitem").filter({ hasText: name });
  await expect(row(codex).getByText("Read allowed")).toBeVisible();
  await expect(row(codex).getByText("Create disabled")).toBeVisible();
  await expect(row(claude).getByText("Read disabled")).toBeVisible();
  await expect(row(claude).getByText("Create allowed")).toBeVisible();
  const body = (await page.locator("body").textContent()) ?? "";
  expect(body.includes(codexKey)).toBe(false);
  expect(body.includes(claudeKey)).toBe(false);
  await expect(page.getByLabel("Connection credential")).toHaveCount(0);
  const pluginList = await page.request.get("/api/auth/api-key/list");
  expect(pluginList.status()).toBe(404);
  const client = new Client({ name: "owner-browser-contract", version: "1" });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL("/api/mcp", baseURL), {
        requestInit: { headers: { Authorization: `Bearer ${codexKey}` } },
      })
    );
    const read = await client.callTool({ name: "test_read", arguments: {} });
    expect(read.structuredContent).toEqual({ allowed: true });
    await row(codex)
      .getByRole("button", { name: "Manage permissions" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Manage permissions" });
    await dialog.getByRole("checkbox", { name: "Read", exact: true }).uncheck();
    await dialog.getByRole("checkbox", { name: "Create", exact: true }).check();
    const release = Promise.withResolvers<undefined>();
    const started = Promise.withResolvers<undefined>();
    await page.route("**/api/rpc/agentAccess/update", async (route) => {
      started.resolve(undefined);
      await release.promise;
      await route.continue();
    });
    try {
      await dialog.getByRole("button", { name: "Save" }).click();
      await started.promise;
      await expect(
        dialog.getByRole("button", { name: "Saving…" })
      ).toBeDisabled();
    } finally {
      release.resolve(undefined);
    }
    await expect(dialog).not.toBeVisible();
    await page.unroute("**/api/rpc/agentAccess/update");
    await expect(row(codex).getByText("Read disabled")).toBeVisible();
    await expect(row(codex).getByText("Create allowed")).toBeVisible();
    const denied = await client.callTool({ name: "test_read", arguments: {} });
    const created = await client.callTool({
      name: "test_create",
      arguments: {},
    });
    expect(denied.isError).toBe(true);
    expect(created.structuredContent).toEqual({ allowed: true });
    await page.reload();
    await expect(row(codex).getByText("Read disabled")).toBeVisible();
    await expect(row(claude).getByText("Create allowed")).toBeVisible();
  } finally {
    await client.close();
  }
});

test("owner confirms revocation of only the selected Agent connection and can retry a failed request", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  if (baseURL === undefined) {
    throw new Error("Missing baseURL");
  }
  const owner = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const selected = await owner.agentAccess.create({
    name: `Revoke Codex ${suffix}`,
    read: true,
    create: true,
  });
  const remaining = await owner.agentAccess.create({
    name: `Keep Claude Code ${suffix}`,
    read: true,
    create: false,
  });
  const client = new Client({ name: "revoke-browser-contract", version: "1" });
  const tool = { name: "test_read", arguments: {} };
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL("/api/mcp", baseURL), {
        requestInit: {
          headers: { Authorization: `Bearer ${selected.credential}` },
        },
      })
    );
    await page.goto("/agent-access");
    const row = page
      .getByRole("listitem")
      .filter({ hasText: selected.connection.name });
    const other = page
      .getByRole("listitem")
      .filter({ hasText: remaining.connection.name });

    await row.getByRole("button", { name: "Revoke", exact: true }).click();
    const confirmation = page.getByRole("alertdialog", {
      name: "Revoke connection",
    });
    await expect(
      confirmation.getByText(selected.connection.name, { exact: false })
    ).toBeVisible();
    await expect(
      confirmation.getByRole("button", { name: "Cancel" })
    ).toBeFocused();
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmation).not.toBeVisible();
    const afterCancel = await client.callTool(tool);
    expect(afterCancel.structuredContent).toEqual({ allowed: true });

    await row.getByRole("button", { name: "Manage permissions" }).click();
    const manage = page.getByRole("dialog", { name: "Manage permissions" });
    await manage.getByRole("button", { name: "Revoke connection" }).click();
    await expect(confirmation).toBeVisible();
    await context.clearCookies();
    await confirmation
      .getByRole("button", { name: "Revoke connection", exact: true })
      .click();
    await expect(confirmation.getByRole("alert")).toHaveText(
      "Unable to revoke the connection. Try again."
    );
    const afterFailure = await client.callTool(tool);
    expect(afterFailure.structuredContent).toEqual({ allowed: true });

    await ownerClient(context, baseURL);
    const release = Promise.withResolvers<undefined>();
    const started = Promise.withResolvers<undefined>();
    await page.route("**/api/rpc/agentAccess/revoke", async (route) => {
      started.resolve(undefined);
      await release.promise;
      await route.continue();
    });
    try {
      await confirmation
        .getByRole("button", { name: "Revoke connection", exact: true })
        .click();
      await started.promise;
      await expect(
        confirmation.getByRole("button", { name: "Revoking…" })
      ).toBeDisabled();
      await expect(
        confirmation.getByRole("button", { name: "Cancel" })
      ).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(confirmation).toBeVisible();
    } finally {
      release.resolve(undefined);
    }
    await expect(confirmation).not.toBeVisible();
    await expect(manage).not.toBeVisible();
    await expect(row).toHaveCount(0);
    await expect(other.getByText("Read allowed")).toBeVisible();
    await expect(other.getByText("Create disabled")).toBeVisible();
    await expect(client.callTool(tool)).rejects.toMatchObject({
      data: { status: 401 },
    });
    await page.reload();
    await expect(row).toHaveCount(0);
    await expect(other).toBeVisible();
  } finally {
    await client.close();
  }
});
