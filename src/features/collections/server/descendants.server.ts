import { sql } from "drizzle-orm";

export const descendants = (ownerId: string, id: string) =>
  sql`WITH RECURSIVE descendants(id) AS (
    SELECT id FROM collection WHERE id = ${id} AND owner_id = ${ownerId}
    UNION
    SELECT c.id FROM collection c JOIN descendants d ON c.parent_id = d.id WHERE c.owner_id = ${ownerId}
  )`;
