import type { Page } from "@playwright/test";

// Archive, Agent connections and Settings are reached from the Account menu.
export const openFromAccountMenu = async (
  page: Page,
  name: "Archive" | "Agent connections" | "Settings"
) => {
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("menuitem", { name }).click();
};
