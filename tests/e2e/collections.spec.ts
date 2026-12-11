import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";

import { test } from "./fixtures/browser";

test("owner organizes a collection tree with stable links and validated edits", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture from the PostgreSQL integration test"
  );
  if (baseURL === undefined) {
    throw new Error("Missing baseURL");
  }
  const cookie = execFileSync(
    "bun",
    [fileURLToPath(new URL("fixtures/owner-session.ts", import.meta.url))],
    {
      encoding: "utf-8",
    }
  );
  const separator = cookie.indexOf("=");
  await context.addCookies([
    {
      name: cookie.slice(0, separator),
      value: cookie.slice(separator + 1),
      url: baseURL,
    },
  ]);
  const space = `Browser ${crypto.randomUUID()}`;
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Spaces" })).toBeVisible();
  const libraryNavigation = page.getByRole("navigation", {
    name: "Library navigation",
  });
  await expect(
    libraryNavigation.getByRole("link", { name: "Library", exact: true })
  ).toHaveAttribute("aria-current", "page");
  const spaces = page.getByRole("list", { name: "Spaces" });
  await expect(
    spaces.getByRole("link", { name: "Design", exact: true })
  ).toBeVisible();
  await expect(
    spaces.getByRole("link", { name: "AI & Workflows", exact: true })
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "New Space" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  const libraryAccessibility = await new AxeBuilder({ page }).analyze();
  expect(libraryAccessibility.violations).toEqual([]);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: "New Space" }).click();
  await page.getByLabel("Name", { exact: true }).fill("   ");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter a name.");
  await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true"
  );
  await page.getByLabel("Name", { exact: true }).fill("Design");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "A Collection with this name already exists here."
  );
  await page.getByLabel("Name", { exact: true }).fill(`  ${space}  `);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByLabel("Name", { exact: true }).press("Enter");
  await page.getByRole("link", { name: space, exact: true }).click();
  const spaceURL = page.url();
  await page.getByRole("button", { name: "New Collection" }).click();
  await expect(
    page.getByLabel("Parent", { exact: true }).locator("option:checked")
  ).toHaveText(space);
  await page.getByLabel("Name", { exact: true }).fill("Navigation");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("link", { name: "Navigation", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Navigation", exact: true })
  ).toBeVisible();
  const childURL = page.url();
  await page.getByRole("button", { name: "Move", exact: true }).click();
  // The integration fixture has a Navigation Collection under Design.
  await page
    .getByLabel("Destination Collection")
    .selectOption({ label: "Design" });
  await page
    .getByRole("form", { name: "Move" })
    .getByRole("button", { name: "Move" })
    .click();
  await expect(page.getByRole("alert")).toHaveText(
    "A Collection with this name already exists here."
  );
  await expect(
    page.getByText(`${space} / Navigation`, { exact: true }).first()
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "New Collection" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Breadcrumbs");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("link", { name: "Breadcrumbs" }).click();
  await expect(
    page.getByRole("heading", { name: "Breadcrumbs" })
  ).toBeVisible();
  const breadcrumbURL = page.url();
  await expect(
    page.getByRole("region", { name: "Items", exact: true })
  ).toContainText("No Items yet");
  await expect(
    page.getByRole("region", { name: "Collections", exact: true })
  ).toContainText("No Collections yet");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  const collectionAccessibility = await new AxeBuilder({ page }).analyze();
  expect(collectionAccessibility.violations).toEqual([]);
  await page.setViewportSize({ width: 1280, height: 720 });
  const guidance = page.getByRole("region", { name: "Collection guidance" });
  await expect(guidance.getByText("Not set").first()).toBeVisible();
  await guidance
    .getByRole("button", { name: "Edit", exact: true })
    .press("Enter");
  await expect(page.getByLabel("Purpose", { exact: true })).toBeFocused();
  await page.keyboard.insertText("Find reusable breadcrumb patterns");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Description", { exact: true })).toBeFocused();
  await page.keyboard.insertText("Navigation reference");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Notes", { exact: true })).toBeFocused();
  await page.keyboard.insertText("Prefer keyboard-accessible examples.");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Include narrow layouts.");
  await expect(guidance.getByRole("status")).toHaveText("Saved");
  const guidanceAccessibility = await new AxeBuilder({ page }).analyze();
  expect(guidanceAccessibility.violations).toEqual([]);
  await guidance
    .getByRole("button", { name: "Save", exact: true })
    .press("Enter");
  await expect(
    guidance.getByText("Find reusable breadcrumb patterns")
  ).toBeVisible();
  await page.goto(spaceURL);
  await page.goto(breadcrumbURL);
  await expect(guidance.getByText("Navigation reference")).toBeVisible();
  await expect(
    guidance.getByText(
      "Prefer keyboard-accessible examples. Include narrow layouts."
    )
  ).toBeVisible();
  await guidance
    .getByRole("button", { name: "Edit", exact: true })
    .press("Enter");
  await expect(page.getByLabel("Purpose", { exact: true })).toHaveValue(
    "Find reusable breadcrumb patterns"
  );
  await page
    .getByLabel("Purpose", { exact: true })
    .fill("Find accessible navigation patterns");
  await guidance
    .getByRole("button", { name: "Save", exact: true })
    .press("Enter");
  await expect(
    guidance.getByText("Find accessible navigation patterns")
  ).toBeVisible();
  await page.reload();
  await expect(
    guidance.getByText("Find accessible navigation patterns")
  ).toBeVisible();
  // Hold the first real autosave while the owner makes another edit.
  const releaseAutosave = Promise.withResolvers<undefined>();
  const autosaveStarted = Promise.withResolvers<undefined>();
  await page.route(
    "**/api/rpc/collections/updateGuidance",
    async (route) => {
      autosaveStarted.resolve(undefined);
      await releaseAutosave.promise;
      await route.continue();
    },
    { times: 1 }
  );
  await guidance
    .getByRole("button", { name: "Edit", exact: true })
    .press("Enter");
  await page.getByLabel("Description", { exact: true }).fill("First edit");
  try {
    await autosaveStarted.promise;
    await page
      .getByLabel("Description", { exact: true })
      .fill("Latest navigation reference");
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await expect(guidance.getByRole("alert")).toContainText(
      "Guidance has unsaved changes."
    );
    await expect(
      guidance.getByRole("button", { name: "Leave page" })
    ).toBeDisabled();
    await expect(page).toHaveURL(breadcrumbURL);
    await guidance.getByRole("button", { name: "Stay here" }).click();
  } finally {
    releaseAutosave.resolve(undefined);
  }
  await expect(guidance.getByRole("status")).toHaveText("Saved");
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
  await page.goto(breadcrumbURL);
  await expect(guidance.getByText("Latest navigation reference")).toBeVisible();
  const stalePage = await context.newPage();
  await stalePage.goto(breadcrumbURL);
  const staleGuidance = stalePage.getByRole("region", {
    name: "Collection guidance",
  });
  await staleGuidance
    .getByRole("button", { name: "Edit", exact: true })
    .press("Enter");
  await page.bringToFront();
  await guidance
    .getByRole("button", { name: "Edit", exact: true })
    .press("Enter");
  await page.getByLabel("Notes", { exact: true }).fill("Latest saved notes");
  await guidance
    .getByRole("button", { name: "Save", exact: true })
    .press("Enter");
  await expect(guidance.getByText("Latest saved notes")).toBeVisible();
  await stalePage.bringToFront();
  await stalePage.getByLabel("Notes", { exact: true }).fill("Stale draft");
  await expect(staleGuidance.getByRole("alert")).toHaveText(
    "Guidance changed in another session. Your edits have not been saved."
  );
  await expect(stalePage.getByLabel("Notes", { exact: true })).toHaveValue(
    "Stale draft"
  );
  const discard = staleGuidance.getByRole("button", {
    name: "Discard edits and reload",
  });
  await expect(discard).toBeEnabled();
  await discard.press("Enter");
  await expect(staleGuidance.getByText("Latest saved notes")).toBeVisible();
  await stalePage.close();
  await page.bringToFront();
  await page.goto(spaceURL);
  await page.getByRole("button", { name: "Rename" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(space);
  await page.getByLabel("Name", { exact: true }).fill("   ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter a name.");
  await expect(
    page.getByRole("heading", { name: space, exact: true })
  ).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Design");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "A Collection with this name already exists here."
  );
  await page.getByLabel("Name", { exact: true }).fill(`${space} renamed`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("heading", { name: `${space} renamed` })
  ).toBeVisible();
  await page.getByRole("button", { name: "Move", exact: true }).click();
  // The Collection itself and its descendants are not offered as destinations.
  await expect(
    page
      .getByLabel("Destination Collection")
      .getByRole("option", { name: `${space} renamed` })
  ).toHaveCount(0);
  await page
    .getByLabel("Destination Collection")
    .selectOption({ label: "Engineering" });
  await page
    .getByRole("form", { name: "Move" })
    .getByRole("button", { name: "Move" })
    .click();
  // The form previews the same path until it closes after a successful move.
  await expect(page.getByRole("form", { name: "Move" })).toHaveCount(0);
  await expect(
    page.getByRole("navigation", { name: "breadcrumb" }).getByRole("listitem")
  ).toHaveText(["Engineering", `${space} renamed`]);
  await page.reload();
  await expect(page).toHaveURL(spaceURL);
  await expect(
    page.getByRole("navigation", { name: "breadcrumb" }).getByRole("listitem")
  ).toHaveText(["Engineering", `${space} renamed`]);
  await page.getByRole("link", { name: "Navigation" }).click();
  await expect(page).toHaveURL(childURL);
  await expect(
    page.getByRole("heading", { name: "Navigation", exact: true })
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});
