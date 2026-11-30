import { expect, test } from "bun:test";

import { collectionPath, moveDestinations } from "./hierarchy";

const entry = (name: string, parentId: string | null = null) => ({
  id: name,
  name,
  parentId,
});
const design = entry("Design");
const navigation = entry("Navigation", design.id);
const breadcrumbs = entry("Breadcrumbs", navigation.id);
const forms = entry("Forms", design.id);
const tree = [design, navigation, breadcrumbs, forms];

test("builds the full Collection path", () => {
  expect(collectionPath(tree, breadcrumbs)).toBe(
    "Design / Navigation / Breadcrumbs"
  );
});

test("excludes the moved Collection and its descendants as destinations", () => {
  expect(moveDestinations(tree, navigation)).toEqual([design, forms]);
});
