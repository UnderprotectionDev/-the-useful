import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { openFromAccountMenu } from "./fixtures/account-menu";
import { test } from "./fixtures/browser";
import { ownerClient } from "./fixtures/owner-client";

// Generated synthetic credentials are deliberately excluded from test artifacts.
test.use({ trace: "off", screenshot: "off", video: "off" });

// Paper 14.1 lists up to two connections as columns: Read and Create rows,
// then the connection's actions. More of them, or a narrow page, show cards.
const connectionEntry = (page: Page, name: string) => {
  const table = page.getByRole("table", { name: "Agent connections" });
  const column = table.getByRole("columnheader", { name });
  const card = page
    .getByRole("list", { name: "Agent connections" })
    .getByRole("listitem", { name });
  const header = column.or(card.getByRole("heading", { name }));
  // The column's place in the table, or null while cards are shown.
  const place = async () => {
    await expect(header).toBeVisible();
    if (await card.isVisible()) {
      return null;
    }
    const headers = await table.getByRole("columnheader").allTextContents();
    return headers.findIndex((text) => text.includes(name));
  };
  return {
    header,
    permission: async (permission: "Read" | "Create") => {
      const index = await place();
      const label = new RegExp(`^${permission}`, "u");
      return index === null
        ? card.getByRole("definition").nth(permission === "Read" ? 0 : 1)
        : table
            .getByRole("row")
            .filter({ has: page.getByRole("rowheader", { name: label }) })
            .getByRole("cell")
            .nth(index - 1);
    },
    actions: async () => {
      const index = await place();
      return index === null
        ? card
        : table.getByRole("row").last().getByRole("cell").nth(index);
    },
  };
};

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
  await page.getByRole("button", { name: "New connection" }).first().click();
  const form = page.getByRole("dialog", { name: "New connection" });
  // A refused submit leads to the field it needs.
  await form.getByRole("button", { name: "Create connection" }).click();
  await expect(form.getByLabel("Name", { exact: true })).toBeFocused();
  const name = `Guide ${crypto.randomUUID()}`;
  await form.getByLabel("Name", { exact: true }).fill(name);
  await form.getByRole("checkbox", { name: "Read", exact: true }).check();
  await form.getByRole("button", { name: "Create connection" }).click();

  const setup = page.getByRole("dialog", { name: `Set up ${name}` });
  await setup.getByRole("tab", { name: "Claude Code", exact: true }).click();
  const credential = await setup
    .getByLabel("Connection credential")
    .inputValue();
  const trigger = setup.getByRole("link", { name: "Agent usage guide" });
  await trigger.press("Enter");
  await expect(page).toHaveURL(/\/agent-access\/guide$/u);
  await expect(
    page.getByRole("heading", { name: "Agent usage guide", level: 1 })
  ).toBeFocused();
  await expect(page.getByText("Check project fit")).toBeVisible();
  await expect(page.getByText(/conditions checked/u)).toBeVisible();
  await expect(
    page.getByText(/Only links you record express your decision/u)
  ).toBeVisible();
  await expect(page.getByText("Failed write", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Connection credential")).toHaveCount(0);
  await page.getByRole("link", { name: "Agent connections" }).last().click();
  await expect(page).toHaveURL(/\/agent-access\/?$/u);
  // Back to setup keeps the client tab and the masked one-time credential.
  await expect(
    setup.getByRole("tab", { name: "Claude Code", exact: true })
  ).toHaveAttribute("aria-selected", "true");
  await expect(setup.getByLabel("Connection credential")).toHaveAttribute(
    "type",
    "password"
  );
  expect(
    (await setup.getByLabel("Connection credential").inputValue()) ===
      credential
  ).toBe(true);
  await setup.getByRole("button", { name: "Done" }).click();
  await expect(setup).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 500 });
  await page.getByRole("link", { name: "Agent usage guide" }).click();
  await expect(page).toHaveURL(/\/agent-access\/guide$/u);
  const failureHeading = page.getByRole("heading", {
    name: "When something goes wrong",
    level: 2,
  });
  await failureHeading.scrollIntoViewIfNeeded();
  await expect(failureHeading).toBeInViewport();
  await expect(page.getByLabel("Connection credential")).toHaveCount(0);
  await page.getByRole("link", { name: "Agent connections" }).last().click();
  await expect(page).toHaveURL(/\/agent-access\/?$/u);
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
  await expect(
    page
      .getByRole("region", { name: "Library", exact: true })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await openFromAccountMenu(page, "Agent connections");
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
    await page.getByRole("button", { name: "New connection" }).first().click();
    const dialog = page.getByRole("dialog", {
      name: new RegExp(`^(?:New connection|Set up ${name})$`, "u"),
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
      dialog.getByRole("heading", { name: `Set up ${name}` })
    ).toBeVisible();
    await page.unroute("**/api/rpc/agentAccess/create");
    await expect(
      dialog.getByText("Your agent uses the Library only when you ask it to.")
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
  const expectPermission = async (
    name: string,
    permission: "Read" | "Create",
    state: "Allowed" | "Disabled"
  ) => {
    await expect(
      await connectionEntry(page, name).permission(permission)
    ).toHaveText(state);
  };
  await expectPermission(codex, "Read", "Allowed");
  await expectPermission(codex, "Create", "Disabled");
  await expectPermission(claude, "Read", "Disabled");
  await expectPermission(claude, "Create", "Allowed");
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
    const codexActions = await connectionEntry(page, codex).actions();
    await codexActions
      .getByRole("button", { name: "Manage permissions" })
      .click();
    const dialog = page.getByRole("dialog", { name: codex });
    // Save stays disabled until Read or Create differs from the saved pair.
    await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
    await dialog.getByRole("checkbox", { name: "Read", exact: true }).uncheck();
    await expect(
      dialog.getByText(`After you save, ${codex} can’t open Collections`, {
        exact: false,
      })
    ).toBeVisible();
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
    await expectPermission(codex, "Read", "Disabled");
    await expectPermission(codex, "Create", "Allowed");
    const denied = await client.callTool({ name: "test_read", arguments: {} });
    const created = await client.callTool({
      name: "test_create",
      arguments: {},
    });
    expect(denied.isError).toBe(true);
    expect(created.structuredContent).toEqual({ allowed: true });
    await page.reload();
    await expectPermission(codex, "Read", "Disabled");
    await expectPermission(claude, "Create", "Allowed");
  } finally {
    await client.close();
  }
});

test("leaving setup without the credential asks once, and a connection name is used once", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  await ownerClient(context, baseURL);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/agent-access");
  const name = `Once ${crypto.randomUUID()}`;
  const form = page.getByRole("dialog", { name: "New connection" });
  const setup = (connection: string) =>
    page.getByRole("dialog", { name: `Set up ${connection}` });
  const submit = async (connection: string) => {
    await form.getByLabel("Name", { exact: true }).fill(connection);
    await form.getByRole("button", { name: "Create connection" }).click();
  };
  const newConnection = page
    .getByRole("button", { name: "New connection" })
    .first();
  const ask = page.getByRole("alertdialog", {
    name: "Close without copying the credential?",
  });
  await newConnection.click();
  await submit(name);
  await expect(setup(name)).toBeVisible();
  await page.keyboard.press("Escape");
  await ask.getByRole("button", { name: "Back to setup" }).click();
  await expect(ask).toHaveCount(0);
  await expect(setup(name).getByLabel("Connection credential")).toBeVisible();
  await page.mouse.click(5, 5);
  await ask.getByRole("button", { name: "Close anyway" }).click();
  await expect(setup(name)).toHaveCount(0);

  await newConnection.click();
  await submit(name);
  const field = form.getByLabel("Name", { exact: true });
  await expect(form.getByRole("alert")).toHaveText(
    `${name} already exists. Choose another name.`
  );
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await submit(`${name} b`);
  await setup(`${name} b`)
    .getByRole("button", { name: "Copy credential" })
    .click();
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("");
  });
  await page.keyboard.press("Escape");
  await expect(setup(`${name} b`)).toHaveCount(0);
  await expect(ask).toHaveCount(0);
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
  const connections = await owner.agentAccess.list();
  const remainingCount = connections.length - 1;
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
    const row = connectionEntry(page, selected.connection.name);
    const other = connectionEntry(page, remaining.connection.name);

    const actions = await row.actions();
    await actions.getByRole("button", { name: "Revoke", exact: true }).click();
    const confirmation = page.getByRole("alertdialog", {
      name: `Revoke ${selected.connection.name}?`,
    });
    // Summarizes what happens to the other connections.
    await expect(
      confirmation.getByText(
        remainingCount === 1
          ? `${remaining.connection.name} keeps its access.`
          : `${remainingCount} other connections keep their access.`
      )
    ).toBeVisible();
    await expect(
      confirmation.getByRole("button", { name: "Cancel" })
    ).toBeFocused();
    await expect(
      confirmation.getByRole("button", {
        name: "Revoke connection",
        exact: true,
      })
    ).toBeInViewport();
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmation).not.toBeVisible();
    const afterCancel = await client.callTool(tool);
    expect(afterCancel.structuredContent).toEqual({ allowed: true });

    await actions.getByRole("button", { name: "Manage permissions" }).click();
    const manage = page.getByRole("dialog", { name: selected.connection.name });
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
    await expect(row.header).toHaveCount(0);
    await expect(await other.permission("Read")).toHaveText("Allowed");
    await expect(await other.permission("Create")).toHaveText("Disabled");
    await expect(client.callTool(tool)).rejects.toMatchObject({
      data: { status: 401 },
    });
    await page.reload();
    await expect(row.header).toHaveCount(0);
    await expect(other.header).toBeVisible();
  } finally {
    await client.close();
  }
});
