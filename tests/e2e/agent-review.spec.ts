import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { z } from "zod";

import { connectAgent } from "./fixtures/agent-client";
import { test } from "./fixtures/browser";
import { editItem, openInspectorTab } from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";
import { loadEveryRow, revealRow } from "./fixtures/workbench-list";

const createdItem = z.object({ id: z.uuid(), revision: z.int() });

test("Review tracks Agent Items through review and return to Raw", async ({
  page,
  baseURL,
  context,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID().slice(0, 8);
  const space = await owner.collections.create({
    name: `Review ${suffix}`,
    parentId: null,
  });
  const collection = await owner.collections.create({
    name: `Recipes ${suffix}`,
    parentId: space.id,
  });
  const agentName = `Review Agent ${suffix}`;
  const { credential } = await owner.agentAccess.create({
    name: agentName,
    create: true,
    read: false,
  });
  const agent = await connectAgent(baseURL, credential);
  const title = (name: string) => `${name} ${suffix}`;
  const content = [{ kind: "text" as const, text: "Review this recipe." }];
  const createAgentItem = async (name: string, collectionIds?: string[]) => {
    const result = await agent.callTool({
      name: "create_item",
      arguments: { title: title(name), content, collectionIds },
    });
    return createdItem.parse(result.structuredContent);
  };
  let filed: z.infer<typeof createdItem>;
  try {
    await createAgentItem("Unfiled");
    filed = await createAgentItem("Filed", [space.id, collection.id]);
    const archived = await createAgentItem("Archived");
    await owner.items.archive({ id: archived.id });
    const trashed = await createAgentItem("Trashed");
    await owner.items.trash({ id: trashed.id });
    const reviewed = await createAgentItem("Reviewed");
    await owner.items.update({ ...reviewed, maturity: "reviewed" });
    await owner.items.capture({
      title: title("Owner"),
      content,
      collectionIds: [],
    });
  } finally {
    await agent.close();
  }

  await page.goto("/");
  const review = page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("link", { name: /^Review [1-9]\d*$/u });
  await expect(review).toHaveAccessibleDescription("Unreviewed agent items");
  await review.click();
  await expect(
    page.getByRole("heading", { name: "Unreviewed agent items" })
  ).toBeVisible();
  const list = page.getByRole("listbox", { name: "Unreviewed agent items" });
  const row = (name: string) =>
    list.getByRole("option").filter({
      has: page.getByText(title(name), { exact: true }),
    });
  const pane = (name: string) =>
    page.getByRole("article", { name: title(name), exact: true });
  await loadEveryRow(page);
  await expect(
    row("Unfiled").getByText("Inbox", { exact: true })
  ).toBeVisible();
  await expect(row("Filed")).toHaveCount(1);
  await expect(row("Filed")).toContainText(agentName);
  // Rows select once the page is interactive.
  await expect(
    page.getByRole("button", { name: "Mark as reviewed" })
  ).toBeEnabled();
  // One row per Item; the preview lists every Collection it belongs to.
  await row("Filed").click();
  await expect(
    pane("Filed").getByRole("link", {
      name: `${space.name} / ${collection.name}`,
      exact: true,
    })
  ).toBeVisible();
  await expect(
    pane("Filed").getByRole("link", { name: space.name, exact: true })
  ).toBeVisible();
  await expect(pane("Filed").getByText(`Saved by ${agentName}`)).toBeVisible();
  await Promise.all(
    ["Archived", "Trashed", "Reviewed", "Owner"].map(async (name) => {
      await expect(row(name)).toHaveCount(0);
    })
  );

  const markReviewed = async (name: string) => {
    await row(name).click();
    await pane(name).getByRole("button", { name: "Mark as reviewed" }).click();
  };
  await markReviewed("Filed");
  await expect(row("Filed")).toHaveCount(0);
  // The reviewed Item stays as a confirmation that still opens it.
  const receipt = page.getByRole("status").filter({ hasText: title("Filed") });
  await expect(receipt).toContainText("Reviewed");
  await expect(
    receipt.getByRole("link", { name: `Open ${title("Filed")}` })
  ).toBeVisible();
  // Undo returns it to the list; Agent edits stay ended.
  await receipt
    .getByRole("button", { name: `Undo review of ${title("Filed")}` })
    .click();
  await expect(row("Filed")).toHaveCount(1);
  await expect(receipt).toHaveCount(0);
  await expect(page.getByText("Agent edits stay ended.")).toBeVisible();
  const returned = await owner.items.detail({ id: filed.id });
  expect(returned).toMatchObject({ maturity: "raw", agentEditLocked: true });
  await markReviewed("Filed");
  await expect(row("Filed")).toHaveCount(0);
  const library = page.getByRole("link", { name: "Library", exact: true });
  await library.click();
  await page.getByRole("link", { name: space.name, exact: true }).click();
  await page.getByRole("link", { name: collection.name, exact: true }).click();
  await page.getByRole("link", { name: title("Filed"), exact: true }).click();
  await page
    .getByRole("dialog", { name: title("Filed") })
    .getByRole("link", { name: "Open as page" })
    .click();
  await openInspectorTab(page, "Organize");
  const maturity = page.getByRole("region", { name: "Maturity" });
  await expect(
    maturity.getByRole("radio", { name: "Reviewed", exact: true })
  ).toBeChecked();
  const raw = maturity.getByRole("radio", { name: "Raw", exact: true });
  await raw.click();
  await expect(raw).toBeChecked();

  const account = page.getByRole("button", { name: "Account", exact: true });
  const reviewMenuItem = page.getByRole("menuitem", {
    name: "Unreviewed agent items",
  });
  await account.click();
  await expect(reviewMenuItem).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await reviewMenuItem.click();
  await expect(row("Filed")).toHaveCount(1);
  await page.reload();
  await revealRow(row("Filed"));
  await expect(row("Filed")).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Mark as reviewed" })
  ).toBeEnabled();
  await row("Filed").click();
  await pane("Filed").getByRole("link", { name: "Open", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: title("Filed") })
  ).toBeVisible();
  await review.click();

  await markReviewed("Filed");
  // Row actions are disabled while the list refreshes.
  await expect(row("Filed")).toHaveCount(0);
  await markReviewed("Unfiled");
  await expect(row("Unfiled")).toHaveCount(0);
  // The shared owner fixture can contain Agent Items from other scenarios.
  if ((await page.getByRole("option").count()) === 0) {
    await expect(review).toHaveCount(0);
    await library.click();
    await account.click();
    await expect(reviewMenuItem).toContainText("All reviewed");
    await reviewMenuItem.click();
    // The closing menu still shows the same words.
    await expect(
      page.getByRole("heading", { name: "All reviewed", exact: true })
    ).toBeVisible();
    await page.setViewportSize({ width: 320, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
  }
});

test("the first owner change warns that it ends agent edits and then says nothing", async ({
  page,
  baseURL,
  context,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID().slice(0, 8);
  const { credential } = await owner.agentAccess.create({
    name: `First change ${suffix}`,
    create: true,
    read: false,
  });
  const agent = await connectAgent(baseURL, credential);
  const createAgentItem = async (title: string) => {
    const result = await agent.callTool({
      name: "create_item",
      arguments: { title, content: [{ kind: "text", text: "A recipe." }] },
    });
    return createdItem.parse(result.structuredContent);
  };
  const tagged = await createAgentItem(`Tagged ${suffix}`);
  const edited = await createAgentItem(`Edited ${suffix}`);
  await agent.close();
  const own = await owner.items.capture({
    title: `Own ${suffix}`,
    content: [{ kind: "text", text: "Mine." }],
    collectionIds: [],
  });
  const note = page.getByText(
    "Your first change ends agent edits on this Item.",
    { exact: true }
  );

  await page.goto(`/inbox?item=${own.id}`);
  const pane = page.getByRole("article", { name: `Own ${suffix}` });
  await expect(pane.getByText("None yet")).toHaveCount(2);
  await expect(note).toHaveCount(0);

  await page.goto(`/inbox?item=${tagged.id}`);
  await expect(note).toBeVisible();
  await page.getByRole("button", { name: "Tags", exact: true }).click();
  await page.getByLabel("Add Tags").fill("first-change");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Add Tags")).toHaveCount(0);
  await expect(note).toHaveCount(0);

  await page.goto(`/items/${edited.id}`);
  await expect(
    page.getByText(/^Your first change, .+ permanently ends agent edits\.$/u)
  ).toBeVisible();
  await editItem(page);
  await expect(note).toBeVisible();
  await page
    .getByLabel("Title", { exact: true })
    .fill(`Edited by the owner ${suffix}`);
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(note).toHaveCount(0);
});

test("on a narrow screen Review opens a tapped Item with its whole action in view", async ({
  page,
  baseURL,
  context,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  await page.setViewportSize({ width: 390, height: 844 });
  const owner = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID().slice(0, 8);
  const { credential } = await owner.agentAccess.create({
    name: `Narrow ${suffix}`,
    create: true,
    read: false,
  });
  const agent = await connectAgent(baseURL, credential);
  const title = `Narrow review ${suffix}`;
  await agent.callTool({
    name: "create_item",
    arguments: { title, content: [{ kind: "text", text: "A recipe." }] },
  });
  await agent.close();
  await page.goto("/unreviewed-agent-items");
  const list = page.getByRole("listbox", { name: "Unreviewed agent items" });
  const row = list.getByRole("option").filter({ hasText: title });
  await revealRow(row);
  await row.click();
  const pane = page.getByRole("article", { name: title, exact: true });
  await expect(list).toBeHidden();
  const mark = pane.getByRole("button", { name: "Mark as reviewed" });
  await expect(mark).toBeInViewport({ ratio: 1 });
  await pane.getByRole("button", { name: "Back to Review" }).click();
  await expect(row).toBeFocused();
  await row.click();
  await mark.click();
  await expect(pane).toHaveCount(0);
});

test("reopening Review shows Items added by an Agent during the Owner session", async ({
  page,
  baseURL,
  context,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const { credential } = await owner.agentAccess.create({
    name: `New Contribution Agent ${crypto.randomUUID().slice(0, 8)}`,
    create: true,
    read: false,
  });
  const title = `New contribution ${crypto.randomUUID()}`;
  await page.goto("/");
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 25_000 });
  const account = page.getByRole("button", { name: "Account", exact: true });
  const review = page.getByRole("menuitem", { name: "Unreviewed agent items" });
  const item = page
    .getByRole("option")
    .filter({ has: page.getByText(title, { exact: true }) });
  await account.click();
  await review.click();
  await expect(
    page.getByRole("heading", { name: "Unreviewed agent items" })
  ).toBeVisible();
  await expect(item).toHaveCount(0);
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(page).toHaveURL(/\/$/u);

  const agent = await connectAgent(baseURL, credential);
  try {
    const result = await agent.callTool({
      name: "create_item",
      arguments: {
        title,
        content: [{ kind: "text", text: "Review this new contribution." }],
      },
    });
    createdItem.parse(result.structuredContent);
  } finally {
    await agent.close();
  }

  await account.click();
  await review.click();
  await revealRow(item);
  await expect(
    page.getByRole("link", { name: /^Review [1-9]\d*$/u })
  ).toBeVisible();
});
