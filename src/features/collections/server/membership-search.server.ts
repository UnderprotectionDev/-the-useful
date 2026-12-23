import { sql } from "drizzle-orm";

import { containsText, searchText } from "@/db/schema/search-expressions";

// Ids of the Items filed in a Collection whose path, written as
// "Space / Collection", contains the text.
export const itemsFiledUnderPath = (ownerId: string, text: string) =>
  sql`WITH RECURSIVE paths(id, path) AS (
      SELECT id, name FROM collection WHERE owner_id = ${ownerId} AND parent_id IS NULL
      UNION ALL
      SELECT c.id, p.path || ' / ' || c.name
      FROM collection c JOIN paths p ON c.parent_id = p.id
      WHERE c.owner_id = ${ownerId}
    )
    SELECT m.item_id FROM membership m JOIN paths p ON p.id = m.collection_id
    WHERE ${containsText(searchText(sql`p.path`), text)}`;
