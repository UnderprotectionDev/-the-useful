import { expect, test } from "bun:test";

import { getSchema } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";

import { contentExtensions } from "@/features/items/content/extensions";

import { inheritedLinkIndexes, linkBlocks } from "./template-links.client";

const schema = getSchema(contentExtensions);
const link = (url = "https://example.com/") => ({
  type: "linkBlock",
  attrs: { url },
});

test("template link ordinals follow the live preorder after insertion and moving", () => {
  const doc = schema.nodeFromJSON({
    type: "doc",
    content: [link(), { type: "blockquote", content: [link()] }],
  });
  const originals = new Set(linkBlocks(doc));
  const top = doc.child(0);
  const nested = doc.child(1);
  const { tr } = EditorState.create({ doc });
  tr.delete(0, top.nodeSize);
  tr.insert(nested.nodeSize, top);
  tr.insert(0, schema.nodeFromJSON(link()));

  expect(inheritedLinkIndexes(tr.doc, originals)).toEqual([1, 2]);
});

test("a copied or edited same-URL link does not inherit provenance", () => {
  const doc = schema.nodeFromJSON({
    type: "doc",
    content: [link(), link()],
  });
  const originals = new Set(linkBlocks(doc));
  const { tr } = EditorState.create({ doc });
  tr.setNodeMarkup(0, undefined, { url: "https://example.org/" });
  tr.setNodeMarkup(0, undefined, link().attrs);
  tr.insert(tr.doc.content.size, schema.nodeFromJSON(link()));

  expect(inheritedLinkIndexes(tr.doc, originals)).toEqual([1]);
});
