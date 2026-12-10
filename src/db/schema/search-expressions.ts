import { sql } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";

// Keep the indexed expressions and query expressions identical.
export const searchText = (...fields: SQLWrapper[]) =>
  sql<string>`library_search_text(${sql.join(fields, sql`, `)})`;
export const storedContentText = (content: SQLWrapper) =>
  sql<string>`library_search_content(${content})`;
export const searchVector = (document: SQLWrapper) =>
  sql`to_tsvector('simple'::regconfig, ${document})`;
export const searchTags = (tags: SQLWrapper) =>
  sql`library_search_tags(${tags})`;
