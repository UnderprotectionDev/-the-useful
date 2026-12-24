import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

// Item page actions as the owner reaches them: the header Mode switch, the
// More menu and the Inspector tabs.

export const inspector = (page: Page) =>
  page.getByRole("complementary", { name: "Inspector", exact: true });

export const openInspectorTab = async (
  page: Page,
  name: "Details" | "Organize" | "History"
) => {
  const tab = inspector(page).getByRole("tab", { name, exact: true });
  // Retries the click: the development server may still be hydrating. An
  // open tab is left alone, so a popover above it can stay open.
  await expect(async () => {
    if ((await tab.getAttribute("aria-selected")) !== "true") {
      await tab.click();
    }
    await expect(tab).toHaveAttribute("aria-selected", "true", {
      timeout: 1000,
    });
  }).toPass();
};

export const editItem = async (page: Page) => {
  await page
    .getByRole("radiogroup", { name: "Item mode" })
    .getByRole("radio", { name: "Edit", exact: true })
    .click();
};

const openItemMenu = async (page: Page) => {
  // Retries the click for the same reason; an open menu is left alone.
  const menu = page.getByRole("menu");
  await expect(async () => {
    if (!(await menu.isVisible())) {
      await page.getByRole("button", { name: "More Item actions" }).click();
    }
    await expect(menu).toBeVisible({ timeout: 1000 });
  }).toPass();
};

// Opens the Archive confirmation from the More menu.
export const startArchive = async (page: Page) => {
  await openItemMenu(page);
  await page.getByRole("menuitem", { name: "Archive…" }).click();
  return page.getByRole("alertdialog", { name: "Archive Item" });
};

export const archiveItem = async (page: Page) => {
  const dialog = await startArchive(page);
  await dialog.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  // Focus returning to the menu's button would close a menu opened before it.
  await expect(
    page.getByRole("button", { name: "More Item actions" })
  ).toBeFocused();
};

export const moveToTrash = async (page: Page) => {
  await openItemMenu(page);
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
};

// The Organize tab's Membership panel: Collection paths with Remove, and
// Add to Collection.
export const openMemberships = async (page: Page) => {
  await openInspectorTab(page, "Organize");
  const panel = inspector(page).getByRole("region", {
    name: "Membership",
    exact: true,
  });
  await expect(panel).toBeVisible();
  return panel;
};

// Opens Add to Collection and finds the Collection by its own name; returns
// its row in the Collection tree.
export const findMembershipTarget = async (page: Page, path: string) => {
  const panel = await openMemberships(page);
  await panel.getByRole("button", { name: "Add to Collection" }).click();
  const name = path.split(" / ").at(-1) ?? path;
  await page
    .getByRole("searchbox", { name: "Search Collections", exact: true })
    .fill(name);
  return page
    .getByRole("tree", { name: "Collections", exact: true })
    .getByRole("treeitem", { name, exact: true });
};

// Adds a Membership from the Add to Collection popover, then closes it.
export const addMembership = async (page: Page, path: string) => {
  const row = await findMembershipTarget(page, path);
  const name = path.split(" / ").at(-1) ?? path;
  await row.getByText(name, { exact: true }).first().click();
  const panel = await openMemberships(page);
  await expect(
    panel.getByRole("link", { name: path, exact: true })
  ).toBeVisible();
  await expect(row).toHaveAccessibleDescription("Added");
  await page.keyboard.press("Escape");
  await expect(row).toHaveCount(0);
};

// The Organize tab's Relationships list, with Add Relationship and Derive
// Item.
export const openRelationships = async (page: Page) => {
  await openInspectorTab(page, "Organize");
  return inspector(page).getByRole("region", {
    name: "Relationships",
    exact: true,
  });
};
