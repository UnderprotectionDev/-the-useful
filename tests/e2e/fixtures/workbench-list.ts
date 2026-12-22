import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

// The Inbox and Unreviewed agent items load 24 Items at a time, and the shared
// owner fixture can hold more from other scenarios.
const loadMore = async (page: Page) => {
  const last = page.getByRole("listbox").getByRole("option").last();
  if ((await last.count()) > 0) {
    await last.scrollIntoViewIfNeeded({ timeout: 500 });
  }
};

// Scrolls until the list shows the row.
export const revealRow = async (row: Locator) => {
  await expect(async () => {
    if ((await row.count()) === 0) {
      await loadMore(row.page());
    }
    await expect(row).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
};

// Scrolls until every Item is listed, so a missing row is missing everywhere.
export const loadEveryRow = async (page: Page) => {
  await expect(
    page
      .getByRole("listbox")
      .getByRole("option")
      .first()
      .or(page.getByText("Inbox is clear", { exact: true }))
  ).toBeVisible();
  await expect(async () => {
    await loadMore(page);
    await expect(
      page.getByText(/loads as you scroll|Loading more Items…/u)
    ).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 20_000 });
};
