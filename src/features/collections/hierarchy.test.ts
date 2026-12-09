import { expect, test } from "bun:test";

import * as fc from "fast-check";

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

test("every ancestor stays eligible when moving a Collection in a chain", () => {
  fc.assert(
    fc.property(
      fc.array(fc.string(), { minLength: 1, maxLength: 24 }),
      fc.nat(),
      (names, offset) => {
        const chain = names.map((name, index) => ({
          id: String(index),
          name,
          parentId: index === 0 ? null : String(index - 1),
        }));
        const position = offset % chain.length;
        const selected = chain[position];
        if (!selected) {
          throw new Error("Expected a nonempty chain");
        }
        expect(collectionPath(chain, selected)).toBe(
          names.slice(0, position + 1).join(" / ")
        );
        expect(moveDestinations(chain, selected)).toEqual(
          chain.slice(0, position)
        );
      }
    )
  );
});
