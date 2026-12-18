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
  // Retries the click: the development server may still be hydrating.
  await expect(async () => {
    await tab.click();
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
  await page.getByRole("button", { name: "More Item actions" }).click();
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
};

// Opens the Move to Trash confirmation from the More menu.
export const startMoveToTrash = async (page: Page) => {
  await openItemMenu(page);
  await page.getByRole("menuitem", { name: "Move to Trash…" }).click();
  return page.getByRole("alertdialog", { name: "Move to Trash" });
};

// Opens (or keeps) the Organize tab's Manage Collections dialog; returns its
// Membership panel.
export const manageMemberships = async (page: Page) => {
  const dialog = page.getByRole("dialog", { name: "Collections" });
  if ((await dialog.count()) === 0) {
    await openInspectorTab(page, "Organize");
    await inspector(page)
      .getByRole("button", { name: "Manage", exact: true })
      .click();
  }
  await expect(dialog).toBeVisible();
  return dialog.getByRole("region", { name: "Membership", exact: true });
};

// The Organize tab's Relationships list, with Link Item and Derive Item.
export const openRelationships = async (page: Page) => {
  await openInspectorTab(page, "Organize");
  return inspector(page).getByRole("region", {
    name: "Relationships",
    exact: true,
  });
};
