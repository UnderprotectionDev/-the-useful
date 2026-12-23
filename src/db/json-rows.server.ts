import { sql } from "drizzle-orm";
import type { SQL, SQLWrapper, WithSubquery } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";

export const selectSnapshot = async <T extends Record<string, SQL>>(
  db: Pick<DatabaseTransaction, "with">,
  fields: T,
  ...queries: WithSubquery[]
) => {
  const [result] = await db
    .with(...queries)
    .select(fields)
    .from(sql`(VALUES (1)) AS snapshot`);
  if (result === undefined) {
    throw new Error("Missing SQL snapshot row");
  }
  return result;
};

type JsonValue<T> = T extends Date ? string : T;
type JsonRow<T> = { [Key in keyof T]: JsonValue<T[Key]> };

export function jsonRows<T>(
  query: PromiseLike<T[]> & SQLWrapper,
  fields: Record<keyof T, unknown>
): SQL<JsonRow<T>[]>;
export function jsonRows(query: SQL): SQL<unknown[]>;
export function jsonRows(query: SQLWrapper, fields?: object) {
  const columns = fields && Object.keys(fields).map(sql.identifier);
  return sql`(
    SELECT coalesce(json_agg(rows), '[]'::json)
    FROM (${query}) AS rows${columns ? sql`(${sql.join(columns, sql`, `)})` : sql.empty()}
  )`;
}
