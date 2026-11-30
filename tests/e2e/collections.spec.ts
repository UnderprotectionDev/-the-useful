import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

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
  await expect(
    page.getByText(`Engineering / ${space} renamed`, { exact: true })
  ).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(spaceURL);
  await expect(
    page.getByText(`Engineering / ${space} renamed`, { exact: true })
  ).toBeVisible();
  await page.getByRole("link", { name: "Navigation" }).click();
  await expect(page).toHaveURL(childURL);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});
