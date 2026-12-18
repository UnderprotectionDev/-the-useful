import { readFile } from "node:fs/promises";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { test } from "./fixtures/browser";
import { ownerClient } from "./fixtures/owner-client";

test.beforeEach(async ({ context }) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
});

const readClipboard = async (page: Page) =>
  await page.evaluate(async () => await navigator.clipboard.readText());

test("the owner can fill a pasted prompt with code-like words and punctuation", async ({
  page,
  context,
  baseURL,
}) => {
  await ownerClient(context, baseURL);
  const source = "import settings for {{product}};";
  await page.goto("/");
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
  await page.evaluate(async (text) => {
    await navigator.clipboard.writeText(text);
  }, source);
  await page.keyboard.press("ControlOrMeta+V");
  const capture = page.getByRole("dialog", { name: "New Item" });
  const itemType = capture.getByRole("combobox", {
    name: "Item type",
    exact: true,
  });
  await itemType.click();
  await page
    .getByRole("option", { name: "Reusable Part", exact: true })
    .click();
  await expect(itemType).toContainText("Reusable Part");
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${source}` }).click();

  const form = page.getByRole("region", { name: "Fill template", exact: true });
  await expect(form).toBeVisible();
  await form
    .getByRole("textbox", { name: "product", exact: true })
    .fill("Notes");
  await form.getByRole("button", { name: "Copy filled text" }).click();
  await expect
    .poll(async () => await readClipboard(page))
    .toBe("import settings for Notes;");
});

test("the owner fills a Reusable Part document and copies it without editing its source", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const paragraphs = [
    "  Product brief: {{product}}  ",
    "",
    "For {{audience:designers}}; ship {{product}}. {{signoff:}}\\{{example}}.",
  ] as const;
  const capture = async (itemType: "Reference" | "Reusable Part") =>
    await owner.items.capture({
      title: `Product brief ${itemType}`,
      itemType,
      collectionIds: [],
      content: {
        document: {
          version: 1,
          doc: {
            type: "doc",
            content: [
              ...paragraphs.map((line) => ({
                type: "paragraph" as const,
                ...(line && {
                  content: [{ type: "text" as const, text: line }],
                }),
              })),
              {
                type: "bulletList",
                content: [
                  {
                    type: "listItem",
                    content: [
                      {
                        type: "paragraph",
                        content: [
                          { type: "text", text: "Confirm {{status:scope}}." },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
        files: [],
      },
    });
  const reference = await capture("Reference");
  const template = await capture("Reusable Part");
  const before = await owner.items.detail({ id: template.id });

  await page.goto(`/items/${reference.id}`);
  await expect(page.getByText("Reference", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copy filled text" })
  ).toHaveCount(0);
  // Without a template form, its text is copied whole with Copy for agent.
  await expect(
    page.getByRole("button", { name: "Copy for agent", exact: true })
  ).toBeVisible();

  await page.goto(`/items/${template.id}`);
  await expect(page.getByText("Reusable Part", { exact: true })).toBeVisible();
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(content.getByText(paragraphs[0], { exact: true })).toBeVisible();
  const form = page.getByRole("region", { name: "Fill template", exact: true });
  const product = form.getByRole("textbox", { name: "product", exact: true });
  const audience = form.getByRole("textbox", { name: "audience", exact: true });
  const output = form.getByRole("textbox", { name: "Filled output" });
  const copy = form.getByRole("button", { name: "Copy filled text" });
  await expect(copy).toBeDisabled();
  await product.fill("   ");
  await expect(copy).toBeDisabled();
  await expect(audience).toHaveAttribute("placeholder", "designers");
  await product.fill("  $& {{audience}}  ");
  const expected =
    "  Product brief:   $& {{audience}}    \n\nFor designers; ship   $& {{audience}}  . {{example}}.\nConfirm scope.";
  await expect(output).toHaveValue(expected);
  await expect(copy).toBeEnabled();
  await product.press("Enter");
  await expect.poll(async () => await readClipboard(page)).toBe(expected);

  await audience.fill("researchers");
  await copy.click();
  await expect
    .poll(async () => await readClipboard(page))
    .toBe(expected.replace("For designers", "For researchers"));

  await page.reload();
  await expect(product).toHaveValue("");
  await expect(copy).toBeDisabled();
  const after = await owner.items.detail({ id: template.id });
  expect(after.content).toEqual(before.content);
  expect(after.revision).toBe(before.revision);
});

test("the owner fills mixed Content text blocks independently and can still copy code and download files", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const code = 'const example = "{{code}}";\n';
  const attachment = "Original notes\r\n  with whitespace.\r\n";
  const { id } = await owner.items.capture({
    title: "Mixed Reusable Part template",
    itemType: "Reusable Part",
    collectionIds: [],
    content: [
      {
        kind: "text",
        text: "Use {{mode:brief}} over {{mode:long}}. {{ invalid }}",
      },
      { kind: "code", text: code },
      { kind: "file", file: new File([attachment], "notes.txt") },
      { kind: "text", text: "Continue in {{mode:review}} mode." },
    ],
  });
  await page.goto(`/items/${id}`);
  const first = page.getByRole("region", { name: "Fill template · Text 1" });
  const last = page.getByRole("region", { name: "Fill template · Text 4" });
  await expect(
    first.getByRole("textbox", { name: "Filled output" })
  ).toHaveValue("Use brief over brief. {{ invalid }}");
  await first.getByRole("textbox", { name: "mode", exact: true }).fill("draft");
  await first.getByRole("button", { name: "Copy filled text" }).click();
  await expect
    .poll(async () => await readClipboard(page))
    .toBe("Use draft over draft. {{ invalid }}");

  await last.getByRole("button", { name: "Copy filled text" }).click();
  await expect
    .poll(async () => await readClipboard(page))
    .toBe("Continue in review mode.");
  await expect(
    page.getByRole("textbox", { name: "code", exact: true })
  ).toHaveCount(0);

  const original = page.getByRole("region", { name: "Content", exact: true });
  await original.getByRole("button", { name: "Copy code 2" }).click();
  await expect.poll(async () => await readClipboard(page)).toBe(code);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    original.getByRole("button", { name: "Download notes.txt" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("notes.txt");
  expect(await readFile(await download.path(), "utf-8")).toBe(attachment);
});
