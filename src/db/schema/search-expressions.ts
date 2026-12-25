import { sql } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";
import { customType } from "drizzle-orm/pg-core";

import { searchTerms } from "@/lib/search-terms";

export const tsvector = customType<{ data: string }>({
  dataType: () => "tsvector",
});

export const searchText = (...fields: SQLWrapper[]) =>
  sql<string>`library_search_text(${sql.join(fields, sql`, `)})`;
export const storedContentText = (content: SQLWrapper) =>
  sql<string>`library_search_content(${content})`;
export const searchVector = (document: SQLWrapper) =>
  sql`to_tsvector('simple'::regconfig, ${document})`;

// Literal substring match against stored normalized text.
export const containsText = (document: SQLWrapper, query: string) => {
  const escaped = query
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_");
  return sql<boolean>`${document} LIKE library_search_text(${`%${escaped}%`})`;
};

// Every word of the query, in any order.
export const containsEveryTerm = (document: SQLWrapper, query: string) =>
  sql`(${sql.join(
    searchTerms(query).map((term) => containsText(document, term)),
    sql` AND `
  )})`;
