import { expect, test } from "@playwright/test";

test("visitors are directed to the private Library sign-in screen", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/u);
  await expect(
    page.getByRole("button", { name: "Sign in with Google" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Library", exact: true })
  ).toHaveCount(0);
});
