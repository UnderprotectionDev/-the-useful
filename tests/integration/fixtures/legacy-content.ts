import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { sql } from "drizzle-orm";
import { bigint, jsonb, pgTable, uuid } from "drizzle-orm/pg-core";
import { z } from "zod";

import type { getDatabase } from "@/db/client.server";
import { migrateDatabase } from "@/db/migrate.server";
import { asset } from "@/db/schema/assets";

type Database = NonNullable<ReturnType<typeof getDatabase>>;

const legacyItemContent = pgTable("item_content", {
  id: uuid().primaryKey(),
  itemId: uuid("item_id").notNull(),
  position: bigint({ mode: "number" }).notNull(),
  content: jsonb().notNull(),
  assetId: uuid("asset_id"),
});

export const legacyItemId = "f0589c10-34a5-43e2-81e5-f5d332d4aa1e";
export const legacyImageId = "f0589c10-34a5-43e2-81e5-f5d332d4aa2e";
export const legacyFileId = "f0589c10-34a5-43e2-81e5-f5d332d4aa3e";
export const legacyImageBytes = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWMQck3/DwAC6QG+MU8cLwAAAABJRU5ErkJggg==",
    "base64"
  )
);
export const legacyFileBytes = Uint8Array.of(0, 255, 65, 13, 10);
export const legacyEntries = [
  { kind: "text", text: "  Legacy text\r\n" },
  {
    kind: "code",
    text: "\tconst legacy = 42;\r\n",
    language: "typescript",
    filename: "legacy.ts",
    usage: "Legacy example",
  },
  { kind: "link", url: "https://example.test/legacy#original" },
  {
    kind: "image",
    filename: "legacy.png",
    assetId: legacyImageId,
    mediaType: "image/png",
    size: legacyImageBytes.length,
    relativePath: "images/legacy.png",
  },
  {
    kind: "file",
    filename: "legacy.bin",
    assetId: legacyFileId,
    mediaType: "application/octet-stream",
    size: legacyFileBytes.length,
    relativePath: "files/legacy.bin",
  },
] as const;

export const migrateThrough = async (
  database: Database,
  migrationIndex: number
) => {
  const journal = z
    .object({
      version: z.string(),
      dialect: z.string(),
      entries: z.array(
        z.object({
          idx: z.number(),
          version: z.string(),
          when: z.number(),
          tag: z.string(),
          breakpoints: z.boolean(),
        })
      ),
    })
    .parse(await Bun.file("drizzle/meta/_journal.json").json());
  const folder = await mkdtemp(path.join(tmpdir(), "legacy-content-"));
  try {
    const entries = journal.entries.filter(({ idx }) => idx <= migrationIndex);
    await mkdir(path.join(folder, "meta"));
    await Bun.write(
      path.join(folder, "meta", "_journal.json"),
      JSON.stringify({ ...journal, entries })
    );
    await Promise.all(
      entries.map(async ({ tag }) => {
        await Bun.write(
          path.join(folder, `${tag}.sql`),
          Bun.file(`drizzle/${tag}.sql`)
        );
      })
    );
    await migrateDatabase(database.$client, folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};

export const seedLegacyContent = async (
  database: Database,
  ownerId: string,
  collectionId: string
) => {
  await database.insert(asset).values([
    {
      id: legacyImageId,
      ownerId,
      filename: "legacy.png",
      mediaType: "image/png",
      width: 1,
      height: 1,
    },
    {
      id: legacyFileId,
      ownerId,
      filename: "legacy.bin",
      mediaType: "application/octet-stream",
    },
  ]);
  await database.execute(sql`INSERT INTO item
    (id, owner_id, title, notes, description, item_type, origin, stance, lifecycle, maturity, validity, created_at, updated_at)
    VALUES (${legacyItemId}, ${ownerId}, 'Migrated mixed Item', 'Legacy notes', 'Legacy description', 'Reusable Part', 'agent:Codex', 'preference', 'archived', 'reviewed', 'verified', '2026-11-26T12:00:00Z', '2026-11-27T13:01:00Z')`);
  await database.insert(legacyItemContent).values(
    legacyEntries.map((entry, position) => ({
      id: crypto.randomUUID(),
      itemId: legacyItemId,
      position,
      content: entry,
      assetId: "assetId" in entry ? entry.assetId : null,
    }))
  );
  // Also cover a native JSONB object alongside the actual legacy Bun/Drizzle string representation.
  await database.execute(
    sql`UPDATE item_content SET content = (content #>> '{}')::jsonb WHERE item_id = ${legacyItemId} AND position = 0`
  );
  // Legacy Bun/Drizzle Source writes also double-encoded JSONB metadata.
  await database.execute(sql`INSERT INTO item_source (id, item_id, url, normalized_url, project, metadata)
    VALUES (${crypto.randomUUID()}, ${legacyItemId}, 'https://example.test/legacy#original', 'https://example.test/legacy', 'Legacy project', to_jsonb('{"title":"Legacy source"}'::text))`);
  await database.execute(
    sql`INSERT INTO membership (item_id, collection_id) VALUES (${legacyItemId}, ${collectionId})`
  );
};
