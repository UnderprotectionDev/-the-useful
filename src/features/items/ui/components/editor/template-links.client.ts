import type { Node } from "@tiptap/pm/model";

export const linkBlocks = (doc: Node) => {
  const links: Node[] = [];
  doc.descendants((node) => {
    if (node.type.name === "linkBlock") {
      links.push(node);
    }
  });
  return links;
};

export const inheritedLinkIndexes = (
  doc: Node,
  originalLinks: ReadonlySet<Node>
) => {
  // Moves preserve node identity. Edits and paste create new nodes, even for
  // the same URL. Each original can account for at most one live occurrence.
  const remaining = new Set(originalLinks);
  const indexes: number[] = [];
  for (const [index, node] of linkBlocks(doc).entries()) {
    if (remaining.delete(node)) {
      indexes.push(index);
    }
  }
  return indexes;
};
