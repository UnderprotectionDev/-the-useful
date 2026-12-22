import { collectionLineage } from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import type { PackageContents, PackageItem } from "@/features/export/schemas";

// One copy of an Item: the package repeats an Item in every folder it is
// filed in.
export interface PackageCopy {
  value: string;
  item: PackageItem;
  folder: CollectionSummary;
}

export interface PackageNode {
  value: string;
  label: string;
  kind: "folder" | "item" | "more";
  copy?: PackageCopy;
  children?: PackageNode[];
}

// A folder with more Items than this lists one and folds the rest.
const itemLimit = 4;

const groupBy = <T>(entries: T[], key: (entry: T) => string | null) => {
  const groups = new Map<string | null, T[]>();
  for (const entry of entries) {
    const group = groups.get(key(entry)) ?? [];
    group.push(entry);
    groups.set(key(entry), group);
  }
  return groups;
};

// Every copy in package order: a folder's child folders, then its own Items.
const listCopies = (
  root: CollectionSummary,
  children: Map<string | null, CollectionSummary[]>,
  { items, memberships }: PackageContents
) => {
  const filed = new Set(
    memberships.map(({ collectionId, itemId }) => `${collectionId}/${itemId}`)
  );
  const copies = new Map<string, PackageCopy[]>();
  const visit = (folder: CollectionSummary): PackageCopy[] => {
    const nested = (children.get(folder.id) ?? []).flatMap(visit);
    const own = items.flatMap((item) => {
      const value = `${folder.id}/${item.id}`;
      return filed.has(value) ? [{ value, item, folder }] : [];
    });
    copies.set(folder.id, own);
    return [...nested, ...own];
  };
  return { ordered: visit(root), byFolder: copies };
};

// The copy the preview opens with: one that shows a shared Item, else the
// first Item filed directly in the Collection.
const openingCopy = (ordered: PackageCopy[], rootId: string) => {
  const active = ordered.filter(({ item }) => item.lifecycle === "active");
  const candidates = active.length > 0 ? active : ordered;
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const { item } of candidates) {
    if (seen.has(item.id)) {
      shared.add(item.id);
    }
    seen.add(item.id);
  }
  return (
    candidates.find(({ item }) => shared.has(item.id)) ??
    candidates.find(({ folder }) => folder.id === rootId) ??
    candidates[0]
  );
};

const fold = (value: string, noun: string, hidden: PackageNode[]) =>
  hidden.length < 2
    ? hidden
    : [
        {
          value,
          label: `${hidden.length} more ${noun}`,
          kind: "more" as const,
          children: hidden,
        },
      ];

export const planPackage = (
  root: CollectionSummary,
  collections: CollectionSummary[],
  contents: PackageContents,
  includeArchived: boolean
) => {
  const byId = new Map(collections.map((entry) => [entry.id, entry]));
  // Folders keep the order they were created in.
  const children = groupBy(
    contents.folderIds.flatMap((id) => byId.get(id) ?? []),
    ({ parentId }) => parentId
  );
  const { ordered, byFolder } = listCopies(root, children, {
    ...contents,
    items: contents.items.filter(
      ({ lifecycle }) => includeArchived || lifecycle === "active"
    ),
  });
  const opening = openingCopy(ordered, root.id);
  const openingPath = new Set(
    opening
      ? collectionLineage(collections, opening.folder).map(({ id }) => id)
      : []
  );

  const folderNode = (folder: CollectionSummary): PackageNode => {
    const folders = (children.get(folder.id) ?? []).map(folderNode);
    // Below the root, the opening path keeps its own row and folds siblings.
    const onPath = folders.filter(({ value }) => openingPath.has(value));
    const folded = folder.id !== root.id && onPath.length > 0;
    const items = (byFolder.get(folder.id) ?? []).map((copy): PackageNode => ({
      value: copy.value,
      label: copy.item.title,
      kind: "item",
      copy,
    }));
    const kept =
      items.find(({ copy }) => copy?.item.id === opening?.item.id) ?? items[0];
    return {
      value: folder.id,
      label: folder.name,
      kind: "folder",
      children: [
        ...(folded ? onPath : folders),
        ...(folded
          ? fold(
              `collections:${folder.id}`,
              "Collections",
              folders.filter(({ value }) => !openingPath.has(value))
            )
          : []),
        ...(kept && items.length > itemLimit
          ? [
              kept,
              ...fold(
                `items:${folder.id}`,
                "Items",
                items.filter((entry) => entry !== kept)
              ),
            ]
          : items),
      ],
    };
  };

  return {
    tree: folderNode(root),
    copies: ordered,
    direct: byFolder.get(root.id) ?? [],
    opening,
  };
};

// The branches to expand so that `value` is visible.
export const branchesTo = (
  node: PackageNode,
  value: string
): string[] | null => {
  if (node.value === value) {
    return [];
  }
  for (const child of node.children ?? []) {
    const path = branchesTo(child, value);
    if (path) {
      return [node.value, ...path];
    }
  }
  return null;
};

// "Navigation / Breadcrumbs", from the package root down; the root's own
// Items show its name.
export const folderPath = (
  root: CollectionSummary,
  collections: CollectionSummary[],
  folder: CollectionSummary
) => {
  const lineage = collectionLineage(collections, folder);
  const inside = lineage.slice(
    lineage.findIndex(({ id }) => id === root.id) + 1
  );
  return (inside.length > 0 ? inside : [root])
    .map(({ name }) => name)
    .join(" / ");
};
