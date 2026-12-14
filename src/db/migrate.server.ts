import type { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";
import { migrate } from "drizzle-orm/bun-sql/migrator";

import { webUrl } from "@/features/items/schemas";

// PostgreSQL has no WHATWG URL parser. Use the canonical application validator
// on a reserved migration connection, then check the exact approved values
// again under the migration's table lock before dropping the old format.
export const migrateDatabase = async (
  client: SQL,
  migrationsFolder = "./drizzle"
) => {
  const connection = await client.reserve();
  try {
    await connection`CREATE TEMP TABLE validated_legacy_content_urls (url text PRIMARY KEY)`;
    const [legacy] = await connection<{ exists: boolean }[]>`
      SELECT to_regclass('public.item_content') IS NOT NULL AS exists
    `;
    if (legacy?.exists === true) {
      const urls = await connection<{ url: unknown }[]>`
        SELECT DISTINCT content->>'url' AS url FROM (
          SELECT CASE jsonb_typeof(content) WHEN 'string' THEN (content #>> '{}')::jsonb ELSE content END AS content
          FROM item_content
        ) legacy WHERE content->>'kind' = 'link'
      `;
      for (const { url } of urls) {
        if (!webUrl.safeParse(url).success) {
          throw new Error("Invalid legacy Item Content URL; migration aborted");
        }
      }
      await Promise.all(
        urls.map(async ({ url }) => {
          await connection`INSERT INTO validated_legacy_content_urls VALUES (${url})`;
        })
      );
    }
    await migrate(drizzle(connection), { migrationsFolder });
  } finally {
    try {
      await connection`DROP TABLE IF EXISTS pg_temp.validated_legacy_content_urls`;
    } finally {
      await connection.release();
    }
  }
};
