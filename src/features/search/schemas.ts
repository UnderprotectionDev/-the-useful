import { z } from "zod";

import { membershipReference } from "@/features/collections/schemas";
import {
  itemDetail,
  itemPageInput,
  itemSummary,
  itemTypes,
  stances,
} from "@/features/items/schemas";

export const searchInput = z.object({
  query: z.string().trim().normalize().max(300).default(""),
  collectionId: z.uuid().optional(),
  directOnly: z.boolean().default(false),
  includeArchived: z.boolean().default(false),
  includeDeprecated: z.boolean().default(false),
  itemType: z.enum(itemTypes).optional(),
  origin: z
    .union([z.enum(["user", "agent", "ai"]), itemDetail.shape.origin])
    .optional(),
  maturity: itemDetail.shape.maturity.optional(),
  validity: itemDetail.shape.validity.optional(),
  stance: z.enum(stances).optional(),
  page: itemPageInput.shape.page,
});
export type SearchInput = z.output<typeof searchInput>;

const searchItem = itemSummary.extend({
  lifecycle: itemDetail.shape.lifecycle.exclude(["trashed"]),
  maturity: itemDetail.shape.maturity,
  validity: itemDetail.shape.validity,
  stance: itemDetail.shape.stance,
  origin: itemDetail.shape.origin,
  memberships: membershipReference.array(),
  summary: z.string(),
  previewAssetId: z.uuid().nullable(),
});
const searchCollection = membershipReference.extend({
  name: z.string(),
  description: z.string(),
});

export const searchResult = z.object({
  items: searchItem.array(),
  collections: searchCollection.array(),
  hasNext: z.boolean(),
});
export type SearchResult = z.infer<typeof searchResult>;

// Value filters narrow to Items; history switches only widen the Item lifecycle.
export const hasItemValueFilters = (input: SearchInput) =>
  [
    input.itemType,
    input.origin,
    input.maturity,
    input.validity,
    input.stance,
  ].some((value) => value !== undefined);

export const hasSearchCriteria = (input: SearchInput) =>
  input.query.length > 0 ||
  input.includeArchived ||
  input.includeDeprecated ||
  hasItemValueFilters(input);
