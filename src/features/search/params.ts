import { z } from "zod";

import { untypedUrlText } from "@/lib/url-text";

import { hasItemValueFilters, searchInput, webSearchInput } from "./schemas";

declare module "@tanstack/react-router" {
  interface HistoryState {
    searchItemFromResults?: boolean;
  }
}

export const searchModalParams = z.object({
  searchModal: searchInput.optional(),
  searchItem: z.uuid().optional().catch(undefined),
});

export const searchParams = webSearchInput
  .omit({ presentation: true })
  .extend({
    query: z.union([webSearchInput.shape.query, untypedUrlText]),
    returnCollectionId: z.uuid().optional().catch(undefined),
  })
  .transform((search) =>
    search.resultType === "collections" && hasItemValueFilters(search)
      ? { ...search, resultType: undefined }
      : search
  );
