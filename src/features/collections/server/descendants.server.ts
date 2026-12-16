import { sql } from "drizzle-orm";

export const descendants = (ownerId: string, id: string) =>
  sql`WITH RECURSIVE descendants(id) AS (
    SELECT id FROM collection WHERE id = ${id} AND owner_id = ${ownerId}
    UNION
    SELECT c.id FROM collection c JOIN descendants d ON c.parent_id = d.id WHERE c.owner_id = ${ownerId}
  )`;

// Adds `subtree_items(id, lifecycle)`: the distinct Items filed anywhere in the
// subtree that a Collection package can contain. Trashed Items are never
// selected. Package counts and package contents both read it.
export const subtreeItems = (ownerId: string, id: string) =>
  sql`${descendants(ownerId, id)}, subtree_items(id, lifecycle) AS (
    SELECT DISTINCT i.id, i.lifecycle FROM membership m
    JOIN descendants d ON m.collection_id = d.id
    JOIN item i ON i.id = m.item_id
    WHERE i.owner_id = ${ownerId} AND i.lifecycle <> 'trashed'
  )`;
