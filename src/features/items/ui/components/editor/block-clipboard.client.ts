import { Fragment, Slice } from "@tiptap/pm/model";
import type { Node } from "@tiptap/pm/model";

import { contentNode } from "@/features/items/content/schema";
import { assetNodeTypes } from "@/features/items/content/serialization";

// Reads back the blocks this app copied, so they can be pasted and moved.
// Attributes come from the clipboard and are checked like stored Content.
export const parseBlock = (name: "image" | "file" | "linkBlock") => () => [
  {
    tag: `div[data-content="${name}"]`,
    getAttrs: (element: HTMLElement) => {
      try {
        const attrs: unknown = JSON.parse(element.dataset.attrs ?? "");
        const parsed = contentNode.safeParse({ type: name, attrs });
        return parsed.success && "attrs" in parsed.data
          ? { ...parsed.data.attrs }
          : false;
      } catch {
        return false;
      }
    },
  },
];

// An image or file is stored with the Item it was added to, so a copy from
// another Item is left out.
export const withoutForeignFiles = (
  slice: Slice,
  known: (assetId: string) => boolean
) => {
  let dropped = false;
  const keep = (fragment: Fragment): Fragment => {
    const nodes: Node[] = [];
    for (const node of fragment.content) {
      if (
        assetNodeTypes.some((type) => type === node.type.name) &&
        !known(String(node.attrs.assetId))
      ) {
        dropped = true;
      } else {
        nodes.push(node.isLeaf ? node : node.copy(keep(node.content)));
      }
    }
    return Fragment.fromArray(nodes);
  };
  const content = keep(slice.content);
  return {
    dropped,
    slice:
      dropped && content.size === 0
        ? Slice.empty
        : new Slice(content, slice.openStart, slice.openEnd),
  };
};
