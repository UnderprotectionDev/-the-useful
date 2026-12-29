import { z } from "zod";

import { membershipReference } from "@/features/collections/schemas";
import {
  galleryItemPreview,
  itemDetail,
  itemPageInput,
  itemSuccessor,
  itemSummary,
  itemTypes,
  stances,
} from "@/features/items/schemas";
import { inputText } from "@/lib/input-text";

export const searchInput = z.object({
  query: inputText.trim().normalize().max(300).default(""),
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
  lifecycle: itemDetail.shape.lifecycle.exclude(["trashed"]).optional(),
  page: itemPageInput.shape.page,
});

export const searchResultType = z.enum([...itemTypes, "collections"]);
export const webSearchInput = searchInput.extend({
  itemTypes: z.enum(itemTypes).array().max(itemTypes.length).optional(),
  collectionFilter: z.uuid().array().max(100).optional(),
  resultType: searchResultType.optional(),
  presentation: z.boolean().optional(),
});
export type WebSearchInput = z.output<typeof webSearchInput>;

export const applyHistoryFilters = (input: WebSearchInput): WebSearchInput => ({
  ...input,
  includeArchived: input.includeArchived || input.lifecycle === "archived",
  includeDeprecated: input.includeDeprecated || input.validity === "deprecated",
});

// Successors named on each result; the count covers all of them.
export const listedSuccessors = 3;

const searchItem = itemSummary.extend({
  lifecycle: itemDetail.shape.lifecycle.exclude(["trashed"]),
  maturity: itemDetail.shape.maturity,
  validity: itemDetail.shape.validity,
  stance: itemDetail.shape.stance,
  origin: itemDetail.shape.origin,
  memberships: membershipReference.array(),
  summary: z.string(),
  previewText: z.string().nullable().optional(),
  tags: z.string().array().optional(),
  previewAssetId: z.uuid().nullable(),
  supersededBy: itemSuccessor.array().max(listedSuccessors),
  supersededByCount: z.int(),
});
const searchCollection = membershipReference.extend({
  name: z.string(),
  description: z.string(),
  itemCount: z.int().optional(),
  matchingItems: z.int().optional(),
  previewAssetIds: z.uuid().array().optional(),
});

export const searchResult = z.object({
  items: searchItem.array(),
  collections: searchCollection.array(),
  hasNext: z.boolean(),
  // A nearby spelling that has results, when the query itself has none.
  suggestion: z.string().optional(),
  gallery: galleryItemPreview.array().optional(),
  facets: z
    .object({
      items: z.int(),
      collections: z.int(),
      history: z.int(),
      types: z.partialRecord(z.enum(itemTypes), z.int()),
      validity: z.partialRecord(itemDetail.shape.validity, z.int()),
    })
    .optional(),
});
export type SearchResult = z.infer<typeof searchResult>;

// Value filters narrow to Items; history switches only widen the Item lifecycle.
export const hasItemValueFilters = (input: WebSearchInput) =>
  [
    input.itemType,
    input.origin,
    input.maturity,
    input.validity,
    input.stance,
    input.lifecycle,
  ].some((value) => value !== undefined) ||
  (input.itemTypes?.length ?? 0) > 0 ||
  (input.collectionFilter?.length ?? 0) > 0;

export const hasSearchCriteria = (input: WebSearchInput) =>
  input.query.length > 0 ||
  input.includeArchived ||
  input.includeDeprecated ||
  hasItemValueFilters(input);
