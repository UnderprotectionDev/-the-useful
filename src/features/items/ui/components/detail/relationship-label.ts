import type { ItemDetail } from "@/features/items/schemas";

// How a relationship reads from this Item: outgoing keeps its type, incoming
// reads the inverse.
export const relationshipLabel = (
  itemId: string,
  relationship: ItemDetail["relationships"][number]
) => {
  const outgoing = relationship.sourceItemId === itemId;
  const { type } = relationship;
  const text = outgoing
    ? type
    : {
        "related to": "related to",
        "derived from": "source of",
        implements: "implemented by",
        "alternative to": "alternative to",
        supersedes: "superseded by",
      }[type];
  return text.charAt(0).toUpperCase() + text.slice(1);
};
