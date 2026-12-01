import { Node } from "@tiptap/core";
import { CodeBlock } from "@tiptap/extension-code-block";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { StarterKit } from "@tiptap/starter-kit";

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
    renderHTML() {
      return ["div", { "data-content": name }];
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
    return ["div", { "data-content": "link" }, String(node.attrs.url)];
  },
});

export const contentExtensions = [
  StarterKit.configure({
    codeBlock: false,
    horizontalRule: false,
    underline: false,
    trailingNode: false,
    link: { openOnClick: false, autolink: false, linkOnPaste: false },
  }),
  ContentCodeBlock,
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit,
  LinkBlock,
  assetNode("image"),
  assetNode("file"),
];
