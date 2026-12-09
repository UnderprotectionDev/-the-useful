import { expect, test as base } from "@playwright/test";

export const test = base.extend({
  page: async ({ page }, runTest) => {
    await runTest(page);
    const errors = await page.pageErrors();
    expect(errors.map((error) => error.message)).toEqual([]);
  },
});
