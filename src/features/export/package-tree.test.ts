import { expect, test } from "bun:test";

import type { PackageItem } from "@/features/export/schemas";

import { branchesTo, folderPath, planPackage } from "./package-tree";
import type { PackageNode } from "./package-tree";

const folder = (id: string, parentId: string | null) => ({
  id,
  name: id,
  parentId,
});
const item = (
  id: string,
  lifecycle: PackageItem["lifecycle"] = "active"
): PackageItem => ({
  id,
  title: id,
  itemType: null,
  description: null,
  previewAssetId: null,
  lifecycle,
  preview: {
    id,
    excerpt: "",
    opening: [],
    code: null,
    filename: null,
    language: null,
    heading: null,
    files: [],
    relatedCount: 0,
    relatedPreviewIds: [],
    url: null,
  },
});
const root = folder("Patterns", "Design");
const collections = [
  folder("Design", null),
  root,
  folder("Navigation", "Patterns"),
  folder("Forms", "Patterns"),
  folder("Breadcrumbs", "Navigation"),
  folder("Menus", "Navigation"),
  folder("Tabs", "Navigation"),
];
// Created in this order.
const folderIds = collections.map(({ id }) => id);
const filed = (collectionId: string, itemId: string) => ({
  collectionId,
  itemId,
});
const outline = (node: PackageNode): unknown =>
  node.children ? { [node.label]: node.children.map(outline) } : node.label;

test("opens on a shared Item and folds the rows around its copies", () => {
  const extra = ["One", "Two", "Three", "Four"].map((id) => item(id));
  const plan = planPackage(
    root,
    collections,
    {
      items: [...extra, item("Shared")],
      memberships: [
        ...extra.map(({ id }) => filed("Patterns", id)),
        filed("Patterns", "Shared"),
        filed("Breadcrumbs", "Shared"),
      ],
      folderIds,
    },
    false
  );
  expect(plan.opening?.value).toBe("Breadcrumbs/Shared");
  expect(outline(plan.tree)).toEqual({
    Patterns: [
      {
        Navigation: [
          { Breadcrumbs: ["Shared"] },
          { "2 more Collections": [{ Menus: [] }, { Tabs: [] }] },
        ],
      },
      { Forms: [] },
      "Shared",
      { "4 more Items": ["One", "Two", "Three", "Four"] },
    ],
  });
  expect(branchesTo(plan.tree, "Patterns/Two")).toEqual([
    "Patterns",
    "items:Patterns",
  ]);
  expect(branchesTo(plan.tree, "missing")).toBeNull();
});

test("adds Archived Items only on request and never opens on one first", () => {
  const contents = {
    items: [item("Old", "archived"), item("Current")],
    memberships: [filed("Patterns", "Old"), filed("Patterns", "Current")],
    folderIds,
  };
  const byDefault = planPackage(root, collections, contents, false);
  expect(byDefault.copies.map(({ item: { id } }) => id)).toEqual(["Current"]);
  const withArchived = planPackage(root, collections, contents, true);
  expect(withArchived.copies.map(({ item: { id } }) => id)).toEqual([
    "Old",
    "Current",
  ]);
  expect(withArchived.opening?.item.id).toBe("Current");
});

test("names folders from the package root", () => {
  const breadcrumbs = folder("Breadcrumbs", "Navigation");
  expect(folderPath(root, collections, breadcrumbs)).toBe(
    "Navigation / Breadcrumbs"
  );
  expect(folderPath(root, collections, root)).toBe("Patterns");
});
