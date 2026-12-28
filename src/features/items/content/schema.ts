import { z } from "zod";

import { relativePath } from "@/features/assets/schemas";
import { inputText, validInputText } from "@/lib/input-text";

import {
  highlightColors,
  textAlignments,
  textColors,
  textFonts,
  textSizes,
} from "./formatting";

export const webUrlMessage = "Enter an HTTP or HTTPS URL.";
export const webUrl = z
  .url({
    protocol: /^https?$/u,
    error: webUrlMessage,
  })
  .check(validInputText)
  // Browsers percent-encode a host the server's URL parser rejects (for
  // example one with a space), so both sides agree on validity.
  .refine(
    (value) => URL.parse(value)?.hostname.includes("%") !== true,
    webUrlMessage
  );

const codeAttrs = z.strictObject({
  language: inputText.max(100).nullish(),
  filename: inputText.max(1024).nullish(),
  usage: inputText.max(10_000).nullish(),
});
const assetAttrs = z.strictObject({
  assetId: z.uuid(),
  filename: inputText,
  mediaType: inputText,
  size: z.number().int().nonnegative(),
  relativePath: relativePath.nullish(),
  alt: inputText.max(1024).nullish(),
});
const alignmentAttrs = z.strictObject({
  textAlign: z.enum(textAlignments).nullish(),
});
const headingAttrs = alignmentAttrs.extend({
  level: z.literal([1, 2, 3, 4, 5, 6]),
});
const orderedListAttrs = z.strictObject({
  start: z.number().int().positive().optional(),
  type: z.enum(["1", "a", "A", "i", "I"]).nullish(),
});
const taskAttrs = z.strictObject({ checked: z.boolean() });
const cellAttrs = z.strictObject({
  colspan: z.number().int().positive().optional(),
  rowspan: z.number().int().positive().optional(),
  colwidth: z.array(z.number().int().nonnegative()).nullish(),
  align: z.enum(["left", "center", "right"]).nullish(),
});
const linkAttrs = z.strictObject({ url: webUrl });
const markSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.enum(["bold", "italic", "strike", "code", "underline"]),
  }),
  z.strictObject({
    type: z.literal("textStyle"),
    attrs: z.strictObject({
      color: z.enum(textColors).nullish(),
      fontFamily: z.enum(textFonts).nullish(),
      fontSize: z.enum(textSizes).nullish(),
    }),
  }),
  z.strictObject({
    type: z.literal("highlight"),
    attrs: z
      .strictObject({ color: z.enum(highlightColors).nullish() })
      .optional(),
  }),
  z.strictObject({
    type: z.literal("link"),
    attrs: z.strictObject({
      href: webUrl,
      target: z.literal("_blank").nullish(),
      rel: inputText.nullish(),
      class: z.null().optional(),
      title: inputText.nullish(),
    }),
  }),
]);
export type ContentMark = z.infer<typeof markSchema>;
export type AssetAttributes = z.infer<typeof assetAttrs>;
type CodeAttributes = z.infer<typeof codeAttrs>;

type ContainerType =
  | "doc"
  | "blockquote"
  | "bulletList"
  | "listItem"
  | "taskList"
  | "table"
  | "tableRow";
interface ContainerNode {
  type: ContainerType;
  content?: ContentNode[];
}
export type ContentNode =
  | ContainerNode
  | {
      type: "paragraph";
      attrs?: z.infer<typeof alignmentAttrs>;
      content?: ContentNode[];
    }
  | { type: "horizontalRule" }
  | { type: "text"; text: string; marks?: ContentMark[] }
  | { type: "hardBreak"; marks?: ContentMark[] }
  | {
      type: "heading";
      attrs: z.infer<typeof headingAttrs>;
      content?: ContentNode[];
    }
  | {
      type: "orderedList";
      attrs?: z.infer<typeof orderedListAttrs>;
      content?: ContentNode[];
    }
  | {
      type: "taskItem";
      attrs: z.infer<typeof taskAttrs>;
      content?: ContentNode[];
    }
  | {
      type: "tableCell" | "tableHeader";
      attrs?: z.infer<typeof cellAttrs>;
      content?: ContentNode[];
    }
  | { type: "codeBlock"; attrs?: CodeAttributes; content?: ContentNode[] }
  | { type: "image" | "file"; attrs: AssetAttributes }
  | { type: "linkBlock"; attrs: z.infer<typeof linkAttrs> };

const nodeSchema: z.ZodType<ContentNode> = z.lazy(() => {
  const content = z.array(nodeSchema).optional();
  return z.discriminatedUnion("type", [
    z.strictObject({
      type: z.enum([
        "doc",
        "blockquote",
        "bulletList",
        "listItem",
        "taskList",
        "table",
        "tableRow",
      ]),
      content,
    }),
    z.strictObject({
      type: z.literal("paragraph"),
      attrs: alignmentAttrs.optional(),
      content,
    }),
    z.strictObject({ type: z.literal("horizontalRule") }),
    z.strictObject({
      type: z.literal("text"),
      text: inputText.min(1).max(1_000_000),
      marks: z.array(markSchema).optional(),
    }),
    z.strictObject({
      type: z.literal("hardBreak"),
      marks: z.array(markSchema).optional(),
    }),
    z.strictObject({
      type: z.literal("heading"),
      attrs: headingAttrs,
      content,
    }),
    z.strictObject({
      type: z.literal("orderedList"),
      attrs: orderedListAttrs.optional(),
      content,
    }),
    z.strictObject({ type: z.literal("taskItem"), attrs: taskAttrs, content }),
    z.strictObject({
      type: z.enum(["tableCell", "tableHeader"]),
      attrs: cellAttrs.optional(),
      content,
    }),
    z.strictObject({
      type: z.literal("codeBlock"),
      attrs: codeAttrs.optional(),
      content,
    }),
    z.strictObject({ type: z.enum(["image", "file"]), attrs: assetAttrs }),
    z.strictObject({ type: z.literal("linkBlock"), attrs: linkAttrs }),
  ]);
});

export const contentNode = nodeSchema;

export const contentDocumentShape = z.strictObject({
  version: z.literal(1),
  doc: z.strictObject({
    type: z.literal("doc"),
    content: z.array(nodeSchema).min(1),
  }),
});
export type ContentDocument = z.infer<typeof contentDocumentShape>;
