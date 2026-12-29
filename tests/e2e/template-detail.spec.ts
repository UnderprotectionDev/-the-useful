import { readFile } from "node:fs/promises";

import { AxeBuilder } from "@axe-core/playwright";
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
  const last = page.getByRole("region", { name: "Fill template · Text 2" });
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
  await original.getByRole("button", { name: "Copy code" }).click();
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

const paragraph = (text: string) => ({
  type: "paragraph" as const,
  content: [{ type: "text" as const, text }],
});

test("the owner fills a formatted template and saves the edited draft as a separate Item", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const title = `System template ${suffix}`;
  const target = `Game ${suffix}`;
  const templates = await owner.collections.create({
    name: `Templates ${suffix}`,
    parentId: null,
  });
  const game = await owner.collections.create({ name: target, parentId: null });
  const { id } = await owner.items.capture({
    title,
    itemType: "Reusable Part",
    stance: "preference",
    tags: ["template"],
    notes: "Only for the template",
    sources: [{ project: "Template project" }],
    collectionIds: [templates.id],
    content: { kind: "text", text: "Replaced below" },
  });
  // More top-level blocks than one ordinary Capture accepts.
  const rules = Array.from({ length: 21 }, (_, index) =>
    paragraph(`Rule ${index + 1}`)
  );
  const formatted = (
    heading: { text: string; bold?: boolean }[],
    values: { cell: string; quote: string }
  ) => [
    {
      type: "heading" as const,
      attrs: { level: 2 as const },
      content: heading.map(({ text, bold }) => ({
        type: "text" as const,
        text,
        ...(bold === true && { marks: [{ type: "bold" as const }] }),
      })),
    },
    {
      type: "bulletList" as const,
      content: [
        {
          type: "listItem" as const,
          content: [paragraph(values.cell)],
        },
      ],
    },
    {
      type: "table" as const,
      content: [
        {
          type: "tableRow" as const,
          content: [
            {
              type: "tableCell" as const,
              content: [paragraph(values.cell)],
            },
          ],
        },
      ],
    },
    { type: "blockquote" as const, content: [paragraph(values.quote)] },
    {
      type: "paragraph" as const,
      content: [
        {
          type: "text" as const,
          text: "Guide",
          marks: [
            {
              type: "link" as const,
              attrs: { href: "https://example.com/guide" },
            },
          ],
        },
      ],
    },
    ...rules,
  ];
  await owner.items.update({
    id,
    revision: 0,
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          content: formatted(
            [
              { text: "Design {{sys" },
              { text: "tem", bold: true },
              { text: "}} now" },
            ],
            { cell: "Tune {{system}}", quote: "Keep \\{{example}}" }
          ),
        },
      },
      files: [],
    },
  });
  const before = await owner.items.detail({ id });

  await page.goto(`/items/${id}`);
  const create = page.getByRole("button", { name: "Create Item", exact: true });
  await expect(create).toBeDisabled();
  await enterAnswer(page, "system", "**Stamina**");
  await expect(create).toBeEnabled();
  await create.focus();
  await page.keyboard.press("Enter");

  const draft = page.getByRole("dialog", { name: "Derive Item" });
  await expect(draft).toHaveAccessibleDescription(
    `Derived from ${title} · Source stays unchanged.`
  );
  const editor = draft.getByRole("textbox", { name: "Content", exact: true });
  await expect(editor).toBeFocused();
  await expect(
    editor.getByRole("heading", { name: "Design **Stamina** now" })
  ).toBeVisible();
  await expect(editor.getByRole("cell")).toHaveText("Tune **Stamina**");
  await expect(editor.getByRole("blockquote")).toHaveText("Keep {{example}}");
  const draftTitle = draft.getByLabel("Title", { exact: true });
  await expect(draftTitle).toHaveValue(title);
  await expect(
    draft.getByRole("combobox", { name: "Item type", exact: true })
  ).toContainText("Note");
  const destination = draft.getByRole("region", { name: "Destination" });
  await expect(destination.getByText("Inbox", { exact: true })).toBeVisible();
  await expect(destination.getByText("Suggested")).toHaveCount(0);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  // Escape asks first, and the filled draft is still there.
  await page.keyboard.press("Escape");
  const discard = page.getByRole("alertdialog", {
    name: "Discard this draft?",
  });
  await discard.getByRole("button", { name: "Keep editing" }).press("Enter");
  await expect(discard).toHaveCount(0);
  await editor.focus();
  await editor.press("ControlOrMeta+A");
  await editor.press("ArrowRight");
  await page.keyboard.insertText(" — written for this game");
  // Editing the Content leaves the title the template gave.
  await expect(draftTitle).toHaveValue(title);
  await draftTitle.fill(`Stamina ${suffix}`);

  // The template moves on while the draft is open; the draft stays as seen.
  await owner.items.update({
    id,
    revision: before.revision,
    content: {
      document: {
        version: 1,
        doc: { type: "doc", content: [paragraph("Rewritten {{other}}")] },
      },
      files: [],
    },
  });
  const revised = await owner.items.detail({ id });

  await destination
    .getByRole("button", { name: "Add to Collection" })
    .press("Enter");
  await page
    .getByRole("searchbox", { name: "Search Collections", exact: true })
    .fill(target);
  await page
    .getByRole("tree", { name: "Collections", exact: true })
    .getByRole("treeitem", { name: target, exact: true })
    .click();
  const picker = page.getByRole("dialog", { name: "Add to Collection" });
  await picker.getByRole("button", { name: "Close", exact: true }).click();
  await expect(picker).toHaveCount(0);
  await draft
    .getByRole("button", { name: "Create Item", exact: true })
    .press("Enter");
  await expect(draft).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: `Stamina ${suffix}`, exact: true })
  ).toBeVisible();

  const createdId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  expect(createdId).not.toBe(id);
  const created = await owner.items.detail({ id: createdId });
  expect(created).toMatchObject({
    itemType: "Note",
    lifecycle: "active",
    maturity: "raw",
    stance: "unspecified",
    tags: [],
    sources: [],
    revision: 0,
    description: null,
  });
  expect(created.notes ?? "").toBe("");
  expect(created.memberships.map(({ collectionId }) => collectionId)).toEqual([
    game.id,
  ]);
  expect(
    created.relationships.map(({ type, targetItemId }) => ({
      type,
      targetItemId,
    }))
  ).toEqual([{ type: "derived from", targetItemId: id }]);
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(
    content.getByRole("heading", { name: "Design **Stamina** now" })
  ).toBeVisible();
  await expect(content.getByRole("listitem")).toHaveText("Tune **Stamina**");
  await expect(content.getByRole("cell")).toHaveText("Tune **Stamina**");
  await expect(content.getByRole("blockquote")).toHaveText("Keep {{example}}");
  await expect(
    content.getByRole("link", { name: "Guide", exact: true })
  ).toHaveAttribute("href", "https://example.com/guide");
  await expect(content).toContainText("Rule 21 — written for this game");
  const after = await owner.items.detail({ id });
  expect(after.content).toEqual(revised.content);
  expect(after.revision).toBe(revised.revision);
});

test("a filled draft survives its template moving to Trash and saves once it is back", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const title = `Decision template ${crypto.randomUUID()}`;
  const { id } = await owner.items.capture({
    title,
    itemType: "Reusable Part",
    collectionIds: [],
    content: { kind: "text", text: "Decide {{topic:combat}}." },
  });
  await page.goto(`/items/${id}`);
  await page.getByRole("button", { name: "Create Item", exact: true }).click();
  const draft = page.getByRole("dialog", { name: "Derive Item" });
  const editor = draft.getByRole("textbox", { name: "Content", exact: true });
  await expect(editor).toBeFocused();
  await editor.press("ControlOrMeta+A");
  await editor.press("ArrowRight");
  await page.keyboard.insertText(" Parry stays.");
  await owner.items.trash({ id });

  await draft.getByRole("button", { name: "Create Item", exact: true }).click();
  await expect(draft.getByRole("alert")).toContainText("Couldn’t save Item");
  await expect(draft.getByRole("alert")).toContainText(
    "The template is no longer available. It may be in Trash."
  );
  await expect(editor).toHaveText("Decide combat. Parry stays.");
  const retry = draft.getByRole("button", { name: "Retry save", exact: true });
  await expect(retry).toBeFocused();

  await owner.items.restore({ id });
  // Nothing was saved by the refused attempt.
  const restored = await owner.items.detail({ id });
  expect(restored.relationships).toEqual([]);
  await retry.press("Enter");
  await expect(draft).toHaveCount(0);
  await expect(page).not.toHaveURL(new RegExp(id, "u"));
  await expect(
    page.getByRole("region", { name: "Content", exact: true })
  ).toHaveText(/Decide combat\. Parry stays\./u);
});

const pixel = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);
const blankPdf = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Count 1 /Kids [3 0 R] >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 72 72] >>
endobj
xref
0 4
0000000000 65535 f
0000000009 00000 n
0000000058 00000 n
0000000115 00000 n
trailer
<< /Size 4 /Root 1 0 R >>
startxref
184
%%EOF
`;

test("one form fills every text block of a mixed template and opens a draft that keeps its other blocks", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const title = `Mixed template ${suffix}`;
  const code = 'const mode = "{{mode:code}}";';
  const image = {
    assetId: crypto.randomUUID(),
    file: new File([pixel], "states.gif", { type: "image/gif" }),
  };
  const notes = {
    assetId: crypto.randomUUID(),
    file: new File([blankPdf], "notes.pdf", { type: "application/pdf" }),
  };
  const assetAttributes = ({ assetId, file }: typeof image) => ({
    assetId,
    filename: file.name,
    mediaType: file.type,
    size: file.size,
    relativePath: `kit/${file.name}`,
  });
  const { id } = await owner.items.capture({
    title,
    itemType: "Reusable Part",
    collectionIds: [],
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          content: [
            paragraph("Build {{constructor}} in {{mode}}."),
            { type: "codeBlock", content: [{ type: "text", text: code }] },
            {
              type: "linkBlock",
              attrs: { url: `https://example.com/${suffix}/{{mode}}` },
            },
            paragraph("Review {{constructor}} in {{mode:draft}} mode."),
            {
              type: "image",
              attrs: { ...assetAttributes(image), alt: "Sidebar states" },
            },
            { type: "file", attrs: assetAttributes(notes) },
          ],
        },
      },
      files: [image, notes],
    },
  });
  const before = await owner.items.detail({ id });
  await page.goto(`/items/${id}`);

  const create = page.getByRole("button", { name: "Create Item", exact: true });
  await expect(create).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Copy for agent", exact: true })
  ).toBeVisible();
  await create.press("Enter");
  const form = page.getByRole("dialog", { name: "Fill variables" });
  const builder = form.getByRole("textbox", {
    name: "constructor",
    exact: true,
  });
  await expect(builder).toBeFocused();
  // Each name is asked once, with the default the whole document uses.
  await expect(form.getByRole("textbox")).toHaveCount(2);
  const mode = form.getByRole("textbox", { name: "mode", exact: true });
  await expect(mode).toHaveAttribute("placeholder", "draft");
  await expect(form.getByRole("note")).toHaveText(
    "Variables inside code aren’t filled. Code is copied unchanged."
  );
  const submit = form.getByRole("button", { name: "Create Item", exact: true });
  await expect(submit).toBeDisabled();
  await builder.fill("   ");
  await expect(submit).toBeDisabled();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  // Closing the form keeps the answers and returns to its button.
  await builder.fill("**Sidebar**");
  await expect(submit).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(form).toHaveCount(0);
  await expect(create).toBeFocused();
  // Copy still fills each text block on its own.
  await expect(
    page
      .getByRole("region", { name: "Fill template · Text 1" })
      .getByRole("button", { name: "Copy filled text" })
  ).toBeDisabled();
  const second = page.getByRole("region", { name: "Fill template · Text 2" });
  await second
    .getByRole("textbox", { name: "constructor", exact: true })
    .fill("Menu");
  await second.getByRole("button", { name: "Copy filled text" }).click();
  await expect
    .poll(async () => await readClipboard(page))
    .toBe("Review Menu in draft mode.");

  await create.press("Enter");
  await expect(builder).toHaveValue("**Sidebar**");
  await builder.press("Enter");
  const draft = page.getByRole("dialog", { name: "Derive Item" });
  await expect(draft).toHaveAccessibleDescription(
    `Derived from ${title} · Source stays unchanged.`
  );
  await expect(form).toHaveCount(0);
  const editor = draft.getByRole("textbox", { name: "Content", exact: true });
  await expect(editor).toBeFocused();
  await expect(editor).toContainText("Build **Sidebar** in draft.");
  await expect(editor).toContainText("Review **Sidebar** in draft mode.");
  await expect(editor).toContainText(code);
  await expect(
    editor.getByRole("textbox", { name: "Link URL", exact: true })
  ).toHaveValue(`https://example.com/${suffix}/{{mode}}`);
  await expect(
    editor.getByRole("textbox", { name: "Alt text", exact: true })
  ).toHaveValue("Sidebar states");
  const paths = editor.getByRole("textbox", { name: "File path", exact: true });
  await expect(paths.nth(0)).toHaveValue("kit/states.gif");
  await expect(paths.nth(1)).toHaveValue("kit/notes.pdf");
  await expect(
    draft.getByRole("combobox", { name: "Item type", exact: true })
  ).toContainText("Note");
  await draft
    .getByRole("button", { name: "Cancel", exact: true })
    .press("Enter");
  await expect(draft).toHaveCount(0);
  await expect(create).toBeFocused();
  const after = await owner.items.detail({ id });
  expect(after.content).toEqual(before.content);
  expect(after.revision).toBe(before.revision);

  await create.press("Enter");
  await expect(builder).toHaveValue("**Sidebar**");
  await builder.press("Enter");
  await expect(editor).toBeFocused();
  await draft.getByRole("button", { name: "Block", exact: true }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.type("/link");
  await draft
    .getByRole("menuitem", { name: "Link block", exact: true })
    .click();
  const addedUrl = `http://localhost/added-${suffix}`;
  await editor
    .getByRole("textbox", { name: "Link URL", exact: true })
    .last()
    .fill(addedUrl);
  await draft.getByRole("button", { name: "Create Item", exact: true }).click();
  await expect(draft).toHaveCount(0);
  await expect(page).not.toHaveURL(new RegExp(id, "u"));
  const createdId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  const created = await owner.items.detail({ id: createdId });
  expect(created.sources.map(({ url }) => url)).toEqual([addedUrl]);
  expect(created.relationships).toMatchObject([
    { type: "derived from", targetItemId: id },
  ]);

  await owner.items.trash({ id });
  await owner.items.deletePermanently({ id, confirmed: true });
  await page.reload();
  const imagePreview = page.getByRole("img", { name: "Sidebar states" });
  await expect(imagePreview).toBeVisible();
  await expect
    .poll(
      async () =>
        await imagePreview.evaluate(
          (element) =>
            element instanceof HTMLImageElement && element.naturalWidth
        )
    )
    .toBe(1);
  await page
    .getByRole("treeitem", { name: "kit/notes.pdf", exact: true })
    .press("Enter");
  const selectedFile = page.getByRole("region", { name: "Selected file" });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    selectedFile
      .getByRole("button", { name: "Download file: notes.pdf", exact: true })
      .click(),
  ]);
  expect(download.suggestedFilename()).toBe("notes.pdf");
  expect(await readFile(await download.path(), "utf-8")).toBe(blankPdf);
});

test("a template that mixes text and code saves as a separate Item with its code unchanged", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const code = "run --target={{target}}\n";
  const { id } = await owner.items.capture({
    title: `Recipe template ${crypto.randomUUID()}`,
    itemType: "Reusable Part",
    collectionIds: [],
    content: [
      { kind: "text", text: "Release {{target:staging}}." },
      { kind: "code", text: code },
      { kind: "text", text: "Watch {{target}}." },
    ],
  });
  await page.goto(`/items/${id}`);
  await page.getByRole("button", { name: "Create Item", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Fill variables" });
  await form.getByRole("textbox", { name: "target" }).fill("production");
  await form.getByRole("button", { name: "Create Item", exact: true }).click();
  const draft = page.getByRole("dialog", { name: "Derive Item" });
  await draft.getByRole("button", { name: "Create Item", exact: true }).click();
  await expect(draft).toHaveCount(0);
  await expect(page).not.toHaveURL(new RegExp(id, "u"));
  const createdId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  const created = await owner.items.detail({ id: createdId });
  expect(created.content.doc.content).toMatchObject([
    paragraph("Release production."),
    { type: "codeBlock", content: [{ type: "text", text: code }] },
    paragraph("Watch production."),
  ]);
  expect(created.itemType).toBe("Note");
  expect(
    created.relationships.map(({ type, targetItemId }) => ({
      type,
      targetItemId,
    }))
  ).toEqual([{ type: "derived from", targetItemId: id }]);
});
