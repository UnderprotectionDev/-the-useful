import { getStyleProperty, Node } from "@tiptap/core";
import { CodeBlock } from "@tiptap/extension-code-block";
import { Highlight } from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import {
  Color,
  FontFamily,
  FontSize,
  TextStyle,
} from "@tiptap/extension-text-style";
import { StarterKit } from "@tiptap/starter-kit";

import {
  allowedStyle,
  displayTextColor,
  highlightColors,
  highlightInk,
  textColors,
  textFonts,
  textSizes,
} from "./formatting";

// Tiptap owns rendering and commands. Limit imported attributes to the same
// portable values as the persisted document; unsupported HTML styles are ignored.
const restrictedColor = Color.extend({
  addGlobalAttributes() {
    return (this.parent?.() ?? []).map((entry) => ({
      ...entry,
      attributes: {
        ...entry.attributes,
        color: {
          ...entry.attributes.color,
          parseHTML: (element: HTMLElement) =>
            allowedStyle(
              element.dataset.color ?? getStyleProperty(element, "color"),
              textColors
            ),
          renderHTML: ({ color }: { color?: string | null }) =>
            typeof color === "string" && color !== ""
              ? {
                  "data-color": color,
                  style: `color: ${displayTextColor(color)}`,
                }
              : {},
        },
      },
    }));
  },
});
const restrictedFont = FontFamily.extend({
  addGlobalAttributes() {
    return (this.parent?.() ?? []).map((entry) => ({
      ...entry,
      attributes: {
        ...entry.attributes,
        fontFamily: {
          ...entry.attributes.fontFamily,
          parseHTML: (element: HTMLElement) =>
            allowedStyle(getStyleProperty(element, "font-family"), textFonts),
        },
      },
    }));
  },
});
const restrictedSize = FontSize.extend({
  addGlobalAttributes() {
    return (this.parent?.() ?? []).map((entry) => ({
      ...entry,
      attributes: {
        ...entry.attributes,
        fontSize: {
          ...entry.attributes.fontSize,
          parseHTML: (element: HTMLElement) =>
            allowedStyle(getStyleProperty(element, "font-size"), textSizes),
        },
      },
    }));
  },
});
const restrictedHighlight = Highlight.extend({
  addAttributes() {
    const attributes = this.parent?.() ?? {};
    return {
      ...attributes,
      color: {
        ...attributes.color,
        parseHTML: (element: HTMLElement) =>
          allowedStyle(
            element.dataset.color ??
              getStyleProperty(element, "background-color"),
            highlightColors
          ),
        renderHTML: ({ color }: { color?: string | null }) =>
          typeof color === "string" && color !== ""
            ? {
                "data-color": color,
                style: `background-color: ${color}; color: ${highlightInk}`,
              }
            : {},
      },
    };
  },
}).configure({ multicolor: true });

export const ContentCodeBlock = CodeBlock.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      filename: { default: null },
      usage: { default: null },
    };
  },
});

export const assetNode = (name: "image" | "file") =>
  Node.create({
    name,
    group: "block",
    atom: true,
    addAttributes() {
      return {
        assetId: { isRequired: true },
        filename: { isRequired: true },
        mediaType: { isRequired: true },
        size: { isRequired: true },
        relativePath: { default: null },
        alt: { default: null },
      };
    },
    renderHTML({ node }) {
      return [
        "div",
        { "data-content": name, "data-attrs": JSON.stringify(node.attrs) },
      ];
    },
  });

export const LinkBlock = Node.create({
  name: "linkBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return { url: { isRequired: true } };
  },
  renderHTML({ node }) {
    return [
      "div",
      { "data-content": "linkBlock", "data-attrs": JSON.stringify(node.attrs) },
      String(node.attrs.url),
    ];
  },
});

export const contentExtensions = [
  StarterKit.configure({
    codeBlock: false,
    trailingNode: false,
    link: { openOnClick: false, autolink: false, linkOnPaste: false },
  }),
  TextStyle,
  restrictedColor,
  restrictedFont,
  restrictedSize,
  restrictedHighlight,
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  ContentCodeBlock,
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit,
  LinkBlock,
  assetNode("image"),
  assetNode("file"),
];
