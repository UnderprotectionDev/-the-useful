import { readFile } from "node:fs/promises";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { test } from "./fixtures/browser";
import { editItem } from "./fixtures/item-page";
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

const enterAnswer = async (page: Page, name: string, value: string) => {
  await page
    .getByRole("button", { name: `Edit answer for ${name}`, exact: true })
    .first()
    .click();
  const answer = page.getByRole("textbox", { name, exact: true });
  await expect(answer).toBeFocused();
  await answer.fill(value);
  await answer.press("Enter");
};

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

  await enterAnswer(page, "product", "Notes");
  await page.getByRole("button", { name: "Copy filled text" }).click();
  await expect
    .poll(async () => await readClipboard(page))
    .toBe("import settings for Notes;");
});

test("variables outside a Reusable Part say how to fill them", async ({
  page,
  context,
  baseURL,
}) => {
  const client = await ownerClient(context, baseURL);
  const capture = async (text: string) =>
    await client.items.capture({
      title: `Hint ${crypto.randomUUID()}`,
      content: { kind: "text", text },
      collectionIds: [],
    });
  const templated = await capture("Fix {{bug}} in {{file}}.");
  const plain = await capture("Nothing to fill.");
  const hint = page.getByText(
    "Set the Item type to Reusable Part to fill in the {{variables}}.",
    { exact: true }
  );
  await page.goto(`/items/${templated.id}`);
  await expect(hint).toBeVisible();
  await client.items.update({
    id: templated.id,
    revision: 0,
    itemType: "Reusable Part",
  });
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Edit answer for bug" })
  ).toBeVisible();
  await expect(hint).toHaveCount(0);
  await page.goto(`/items/${plain.id}`);
  await expect(page.getByText("Nothing to fill.").first()).toBeVisible();
  await expect(hint).toHaveCount(0);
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
                  content:
                    line === paragraphs[0]
                      ? [
                          {
                            type: "text" as const,
                            text: "  Product brief: {{pro",
                          },
                          {
                            type: "text" as const,
                            text: "duct",
                            marks: [{ type: "bold" as const }],
                          },
                          { type: "text" as const, text: "}}  " },
                        ]
                      : [{ type: "text" as const, text: line }],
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
  const copy = page.getByRole("button", { name: "Copy filled text" });
  await expect(copy).toBeDisabled();
  await expect(
    content.getByRole("button", { name: "Edit answer for product" })
  ).toHaveCount(2);
  await enterAnswer(page, "product", "   ");
  await expect(copy).toBeDisabled();
  await content
    .getByRole("button", { name: "Edit answer for audience" })
    .click();
  await expect(page.getByRole("textbox", { name: "audience" })).toHaveAttribute(
    "placeholder",
    "designers"
  );
  await page.keyboard.press("Escape");
  await expect(
    content.getByRole("button", { name: "Edit answer for audience" })
  ).toBeFocused();

  await enterAnswer(page, "product", "  $& {{audience}}  ");
  const expected =
    "  Product brief:   $& {{audience}}    \n\nFor designers; ship   $& {{audience}}  . {{example}}.\nConfirm scope.";
  await expect(
    page.getByRole("button", { name: "Change answers" })
  ).toBeFocused();
  await expect(content.getByText("Confirm scope.")).toBeVisible();
  await copy.click();
  await expect.poll(async () => await readClipboard(page)).toBe(expected);

  await page.getByRole("button", { name: "Change answers" }).click();
  await enterAnswer(page, "audience", "researchers");
  await expect(
    content.getByRole("button", { name: "Edit answer for audience" })
  ).toBeFocused();
  await page.getByRole("button", { name: "Show filled output" }).click();
  await copy.click();
  await expect
    .poll(async () => await readClipboard(page))
    .toBe(expected.replace("For designers", "For researchers"));

  await page.getByRole("button", { name: "Template copy options" }).click();
  await page.getByRole("menuitem", { name: "Show original template" }).click();
  await expect(content).toContainText("Product brief: {{product}}");
  await page.getByRole("button", { name: "Back to preview" }).click();
  await expect(copy).toBeEnabled();

  await page.reload();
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

test("the owner turns selected text into a variable through the existing Item editor", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: "Editable template",
    itemType: "Reusable Part",
    collectionIds: [],
    content: {
      kind: "text",
      text: "For {{audience:designers}}, finish in five minutes",
    },
  });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  await editor.press("ControlOrMeta+A");
  await editor.press("ArrowRight");
  const selectWord =
    process.platform === "darwin"
      ? "Alt+Shift+ArrowLeft"
      : "Control+Shift+ArrowLeft";
  await editor.press(selectWord);
  await editor.press(selectWord);
  const makeVariable = page.getByRole("button", { name: "Make variable" });
  await makeVariable.click();
  const name = page.getByRole("textbox", { name: "Name", exact: true });
  await expect(name).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(name).toBeHidden();
  await expect(editor).toBeFocused();

  await makeVariable.press("Enter");
  await expect(name).toBeFocused();
  const defaultValue = page.getByRole("textbox", {
    name: "Default (optional)",
  });
  await expect(defaultValue).toHaveValue("five minutes");
  await defaultValue.press("Escape");
  await expect(defaultValue).toBeHidden();
  await expect(editor).toBeFocused();

  await makeVariable.press("Enter");
  await expect(name).toBeFocused();
  await expect(defaultValue).toHaveValue("five minutes");
  await name.fill("123");
  await page.getByRole("button", { name: "Insert variable" }).click();
  await expect(page.getByRole("alert")).toContainText("Use a valid name");
  await name.fill("setup_target");
  await page.getByRole("button", { name: "Insert variable" }).click();
  await expect(editor).toContainText("{{setup_target:five minutes}}");
  await expect(
    page.getByRole("button", { name: /setup_target/u })
  ).toContainText("Default: five minutes");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Copy filled text" })
  ).toBeEnabled();
  const detail = await owner.items.detail({ id });
  expect(detail.templates?.[0]?.variables).toContainEqual({
    name: "setup_target",
    defaultValue: "five minutes",
  });
});
