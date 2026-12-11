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
    createAllowed: boolean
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
    await dialog.getByRole("button", { name: "Create connection" }).click();
    await expect(
      dialog.getByRole("heading", { name: "Setup instructions" })
    ).toBeVisible();
    await expect(
      dialog.getByText("only when explicitly requested by the user", {
        exact: false,
      })
    ).toBeVisible();
    await expect(
      dialog.getByText(`codex mcp add useful-parts --url ${baseURL}/api/mcp`, {
        exact: false,
      })
    ).toBeVisible();
    await expect(
      dialog.getByText("Claude Code", { exact: true })
    ).toBeVisible();
    const credential = await dialog
      .getByLabel("Connection credential")
      .inputValue();
    expect(credential.length).toBeGreaterThan(32);
    await dialog.getByRole("button", { name: "Copy", exact: true }).click();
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
  const codexKey = await create(codex, true, false);
  const claudeKey = await create(claude, false, true);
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
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).not.toBeVisible();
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
