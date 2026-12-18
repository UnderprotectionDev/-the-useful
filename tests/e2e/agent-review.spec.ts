import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { z } from "zod";

import { connectAgent } from "./fixtures/agent-client";
import { test } from "./fixtures/browser";
import { openInspectorTab } from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";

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
  const { credential } = await owner.agentAccess.create({
    name: "Review Agent",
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
  try {
    await createAgentItem("Unfiled");
    await createAgentItem("Filed", [space.id, collection.id]);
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
  const list = page.getByRole("list", { name: "Unreviewed agent items" });
  const row = (name: string) =>
    list.getByRole("listitem").filter({
      has: page.getByRole("link", { name: title(name), exact: true }),
    });
  await expect(
    row("Unfiled").getByText("Inbox", { exact: true })
  ).toBeVisible();
  await expect(row("Filed")).toHaveCount(1);
  await expect(
    row("Filed").getByText(`${space.name} / ${collection.name}`, {
      exact: true,
    })
  ).toBeVisible();
  await expect(
    row("Filed").getByText(space.name, { exact: true })
  ).toBeVisible();
  await expect(row("Filed").getByText("Review Agent (Agent)")).toBeVisible();
  await Promise.all(
    ["Archived", "Trashed", "Reviewed", "Owner"].map(async (name) => {
      await expect(row(name)).toHaveCount(0);
    })
  );

  const markReviewed = (name: string) =>
    row(name).getByRole("button", { name: "Mark as reviewed" });
  await markReviewed("Filed").click();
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
  await expect(row("Filed")).toHaveCount(1);
  await row("Filed")
    .getByRole("link", { name: title("Filed") })
    .click();
  await expect(
    page.getByRole("heading", { name: title("Filed") })
  ).toBeVisible();
  await review.click();

  await markReviewed("Filed").click();
  // Row actions are disabled while the list refreshes.
  await expect(row("Filed")).toHaveCount(0);
  await markReviewed("Unfiled").click();
  await expect(row("Unfiled")).toHaveCount(0);
  // The shared owner fixture can contain Agent Items from other scenarios.
  if ((await list.getByRole("listitem").count()) === 0) {
    await expect(review).toHaveCount(0);
    await library.click();
    await account.click();
    await expect(reviewMenuItem).toContainText("All reviewed");
    await reviewMenuItem.click();
    await expect(page.getByText("All reviewed", { exact: true })).toBeVisible();
  }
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
    name: "New Contribution Agent",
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
  const item = page.getByRole("link", { name: title, exact: true });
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
  await expect(item).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^Review [1-9]\d*$/u })
  ).toBeVisible();
});
