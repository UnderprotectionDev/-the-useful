import { expect, test } from "bun:test";

import type { ContentDocument, ContentMark, ContentNode } from "./schema";
import {
  fillTemplateDocument,
  hasCodeVariables,
  projectTemplateDocument,
} from "./template-document";
import {
  fillTemplate,
  readTemplateDocumentVariables,
  readTemplateTargets,
  templateValues,
} from "./templates";
import { contentDocument } from "./validation";

const document = (...content: ContentNode[]): ContentDocument => ({
  version: 1,
  doc: { type: "doc", content },
});
const text = (value: string, ...marks: ContentMark[]): ContentNode => ({
  type: "text",
  text: value,
  ...(marks.length > 0 ? { marks } : {}),
});
const paragraph = (...content: ContentNode[]): ContentNode => ({
  type: "paragraph",
  content,
});

test("fills rich Content in place in the structure with the opening character's marks", () => {
  const bold = { type: "bold" } as const;
  const italic = { type: "italic" } as const;
  const link = {
    type: "link",
    attrs: { href: "https://example.com" },
  } as const;
  const richTemplate = (title: ContentNode[], value: string) =>
    document(
      { type: "heading", attrs: { level: 2 }, content: title },
      {
        type: "orderedList",
        attrs: { start: 3 },
        content: [
          { type: "listItem", content: [paragraph(text(value, italic))] },
        ],
      },
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              { type: "tableCell", content: [paragraph(text(value, link))] },
            ],
          },
        ],
      },
      { type: "blockquote", content: [paragraph(text(value))] }
    );
  const source = richTemplate(
    [text("Ship {{", bold), text("name}} today", italic)],
    "{{name}}"
  );
  const original = structuredClone(source);
  const value = " **Ready**\n[link](https://example.org) {{again}} ";
  const result = fillTemplateDocument(source, new Map([["name", value]]));

  expect(result).toEqual(
    richTemplate([text(`Ship ${value}`, bold), text(" today", italic)], value)
  );
  expect(contentDocument.safeParse(result).success).toBe(true);
  expect(source).toEqual(original);
});

test("uses the first explicit default throughout the document and accepts an empty default", () => {
  const source = document(
    paragraph(text("{{name}} / {{blank:}}")),
    paragraph(text("{{name:first}} / {{name:second}} / {{blank:later}}")),
    paragraph(text("{{missing}}")),
    paragraph(text("{{blank}}"))
  );
  const entries = new Map([["name", " \t "]]);

  expect(fillTemplateDocument(source, entries)).toEqual(
    document(
      paragraph(text("first / ")),
      paragraph(text("first / first / ")),
      paragraph(text("{{missing}}")),
      paragraph()
    )
  );
});

test("removes only the escape character and leaves invalid and interrupted tokens literal", () => {
  const bold = { type: "bold" } as const;
  const hardBreak = { type: "hardBreak" } as const;
  const source = document(
    paragraph(text("\\"), text("{{", bold), text("name}} {{1bad}}")),
    paragraph(text("{{name:"), hardBreak, text("default}} {{name}}")),
    paragraph(text("{{na")),
    paragraph(text("me}}"))
  );

  expect(fillTemplateDocument(source, new Map([["name", "Ada"]]))).toEqual(
    document(
      paragraph(text("{{", bold), text("name}} {{1bad}}")),
      paragraph(text("{{name:"), hardBreak, text("default}} Ada")),
      paragraph(text("{{na")),
      paragraph(text("me}}"))
    )
  );
});

test("keeps code and standalone links unchanged while filling prose across them", () => {
  const code: ContentNode = {
    type: "codeBlock",
    attrs: { language: "js" },
    content: [text("{{name:ignored}}")],
  };
  const link: ContentNode = {
    type: "linkBlock",
    attrs: { url: "https://example.com" },
  };
  const source = document(
    paragraph(text("{{name}}")),
    code,
    link,
    paragraph(text("{{name:prose}}"))
  );

  expect(fillTemplateDocument(source, new Map())).toEqual(
    document(paragraph(text("prose")), code, link, paragraph(text("prose")))
  );
});

test("keeps mixed Content Copy defaults local to each target", () => {
  const source = document(
    paragraph(text("{{name:first}} \\{{name}}")),
    { type: "codeBlock", content: [text("{{name:code}}")] },
    paragraph(text("{{name:second}}"))
  );

  expect(
    readTemplateTargets(source).map((target) => ({
      blockIndex: target.blockIndex,
      output: fillTemplate(target, new Map()).output,
    }))
  ).toEqual([
    { blockIndex: 0, output: "first {{name}}" },
    { blockIndex: 2, output: "second" },
  ]);
});

test("asks each prose variable of mixed Content once, with the default filling uses", () => {
  const source = document(
    paragraph(text("{{name}} {{constructor}} \\{{literal}}")),
    { type: "codeBlock", content: [text("{{name:code}} {{only_code}}")] },
    { type: "linkBlock", attrs: { url: "https://example.com/{{path}}" } },
    { type: "blockquote", content: [paragraph(text("{{name:prose}}"))] },
    paragraph(text("{{name:later}}"))
  );
  const variables = readTemplateDocumentVariables(source);

  expect(variables).toEqual([
    { name: "name", defaultValue: "prose" },
    { name: "constructor", defaultValue: undefined },
  ]);
  expect(
    templateValues(variables, new Map()).get("constructor")
  ).toBeUndefined();
  const entries = new Map([["constructor", "built"]]);
  expect(fillTemplateDocument(source, entries).doc.content[0]).toEqual(
    paragraph(text("prose built {{literal}}"))
  );
});

const listedCode = (value: string) =>
  document(paragraph(text("{{name}}")), {
    type: "bulletList",
    content: [
      {
        type: "listItem",
        content: [paragraph(), { type: "codeBlock", content: [text(value)] }],
      },
    ],
  }).doc;

test("finds unescaped variables in code only", () => {
  expect(hasCodeVariables(listedCode("run {{target}}"))).toBe(true);
  expect(hasCodeVariables(listedCode("run \\{{target}} {{ target }}"))).toBe(
    false
  );
});

test("projects one preview marker for a token split across text nodes", () => {
  const markers: ContentNode[] = [];
  const source = document(
    paragraph(text("{{", { type: "bold" }), text("name}}"))
  );
  const result = projectTemplateDocument(source, (name, block, marker) => {
    expect([name, block]).toEqual(["name", true]);
    markers.push(marker);
    return marker;
  });

  expect(markers).toEqual([text("{{")]);
  const [block] = result.doc.content;
  expect(block?.type).toBe("paragraph");
  if (block?.type === "paragraph") {
    expect(block.content?.[0]).toBe(markers[0]);
  }
});
