import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";

import { test } from "./fixtures/browser";
import { inspector, openInspectorTab } from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";

test.skip(
  process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
  "Requires the isolated owner fixture"
);

test("owner can inspect a stored component preview alongside its source and context", async ({
  page,
  context,
  baseURL,
  request,
}) => {
  const owner = await ownerClient(context, baseURL);
  const source = new File(
    ['export const sidebarLabel = "Bookmarks";\n'],
    "sidebar.ts",
    { type: "text/plain" }
  );
  const imageBytes = Buffer.from(
    "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    "base64"
  );
  const image = new File([imageBytes], "sidebar.gif", { type: "image/gif" });
  const files = [source, image].map((file) => ({
    assetId: crypto.randomUUID(),
    file,
  }));
  const title = `Sidebar component ${crypto.randomUUID()}`;
  const item = await owner.items.capture({
    title,
    itemType: "Reusable Part",
    collectionIds: [],
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          content: files.map(({ assetId, file }) => ({
            type: file === image ? "image" : "file",
            attrs: {
              assetId,
              filename: file.name,
              mediaType: file.type,
              size: file.size,
              relativePath: `sidebar/${file.name}`,
              ...(file === image ? { alt: "Sidebar states" } : {}),
            },
          })),
        },
      },
      files,
    },
  });
  const usage = "Add the Sidebar to the Library layout.";
  const compatibility = "React 19";
  const captured = await owner.items.detail({ id: item.id });
  const prepared = await owner.items.update({
    id: item.id,
    revision: captured.revision,
    usage,
    compatibility,
  });
  const previous = await owner.items.setValidity({
    id: item.id,
    revision: prepared.revision,
    validity: "verified",
    evidence: {
      scope: "Collapsed layout",
      version: "1.0",
      conditions: "Desktop",
      date: "2026-12-01",
      notes: "Checked the collapsed layout.",
    },
  });
  await owner.items.setValidity({
    id: item.id,
    revision: previous.revision,
    validity: "verified",
    evidence: {
      scope: "Collapsed and expanded layouts",
      version: "1.1",
      conditions: "Desktop and mobile",
      date: "2026-12-02",
      notes: "Checked both layouts with keyboard navigation.",
    },
  });
  const referenceTitle = `Sidebar design ${crypto.randomUUID()}`;
  const reference = await owner.items.capture({
    title: referenceTitle,
    itemType: "Reference",
    collectionIds: [],
    content: { kind: "text", text: "Sidebar layout and focus guidance" },
  });
  await owner.items.addRelationship({
    sourceItemId: item.id,
    targetItemId: reference.id,
    type: "implements",
  });
  await page.goto(`/items/${item.id}`);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const preview = page
    .getByRole("region", { name: "Stored preview" })
    .getByRole("img", { name: "Sidebar states" });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty("naturalWidth", 1);
  const path = await preview.getAttribute("src");
  if (path === null) {
    throw new Error("Missing stored preview URL");
  }
  const original = await context.request.get(path);
  expect(await original.body()).toEqual(imageBytes);
  const unauthorized = await request.get(path);
  expect(unauthorized.status()).toBe(401);

  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
  const tree = page.getByRole("region", { name: "Files" });
  await tree
    .getByRole("button", { name: "sidebar", exact: true })
    .press("Enter");
  await tree.getByRole("button", { name: "sidebar/sidebar.ts" }).press("Enter");
  await expect(
    tree.getByRole("region", { name: "Selected file" })
  ).toContainText('export const sidebarLabel = "Bookmarks";');
  const useIt = inspector(page).getByRole("region", { name: "Use it" });
  await expect(useIt.getByText(usage, { exact: true })).toBeVisible();
  await expect(useIt.getByText(compatibility, { exact: true })).toBeVisible();
  await openInspectorTab(page, "History");
  await expect(
    page.getByRole("region", { name: "Current verification" })
  ).toContainText("Checked both layouts with keyboard navigation.");
  await expect(
    page.getByRole("region", { name: "Verification history" })
  ).toContainText("Checked the collapsed layout.");
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  const relationships = page.getByRole("region", { name: "Related Items" });
  await relationships
    .getByRole("link", { name: referenceTitle })
    .press("Enter");
  await expect(page).toHaveURL(`/items/${reference.id}`);
  await expect(
    page.getByRole("heading", { name: referenceTitle })
  ).toBeVisible();
});

test("owner can open a component's demo Source without changing Validity", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const demoUrl = `https://example.test/sidebar/${crypto.randomUUID()}`;
  const markup = "<h2>Running Sidebar Demo</h2>";
  const item = await owner.items.capture({
    title: `Sidebar with a demo ${crypto.randomUUID()}`,
    itemType: "Reusable Part",
    collectionIds: [],
    content: {
      kind: "code",
      language: "html",
      filename: "sidebar.html",
      text: markup,
    },
    sources: [{ url: demoUrl }],
  });
  const captured = await owner.items.detail({ id: item.id });
  let demoRequests = 0;
  await context.route(demoUrl, async (route) => {
    demoRequests += 1;
    await route.fulfill({ body: "Sidebar demo" });
  });

  await page.goto(`/items/${item.id}`);
  // The Inspector lists the Source as an external link.
  const demo = inspector(page)
    .getByRole("region", { name: "Source", exact: true })
    .getByRole("link", { name: demoUrl.replace("https://", "") });
  await expect(demo).toBeVisible();
  await expect(demo).toHaveAttribute("href", demoUrl);
  await expect(page.getByLabel("sidebar.html", { exact: true })).toContainText(
    markup
  );
  await expect(
    page.getByRole("heading", { name: "Running Sidebar Demo" })
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Stored preview" })
  ).toHaveCount(0);
  expect(demoRequests).toBe(0);

  const popup = page.waitForEvent("popup");
  await demo.press("Enter");
  const opened = await popup;
  await expect(opened).toHaveURL(demoUrl);
  await opened.close();
  expect(await owner.items.detail({ id: item.id })).toMatchObject({
    revision: captured.revision,
    validity: "unspecified",
    verification: null,
    verificationHistory: [],
  });
});
