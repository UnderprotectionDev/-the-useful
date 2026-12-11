-- Derived search documents are indexed directly on their canonical rows.
-- No independent search table or asynchronous refresh is needed.
SET LOCAL lock_timeout = '5s';--> statement-breakpoint
SET LOCAL statement_timeout = '120s';--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE FUNCTION library_search_text(VARIADIC fields text[]) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  -- NFC first also folds decomposed I + dot to İ. Map dotted capital I to
  -- ASCII I before root lowercasing; preserve English I and Turkish dotless ı.
  SELECT left(normalize(lower(replace(normalize(array_to_string(fields, ' ')), 'İ', 'I') COLLATE "und-x-icu")), 100000)
$$;--> statement-breakpoint
CREATE FUNCTION library_search_tags(tags text[]) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT array_to_string(tags, ' ')
$$;--> statement-breakpoint
CREATE FUNCTION library_search_content(document jsonb) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  -- Text-bearing Tiptap blocks own visible text. Join adjacent inline nodes
  -- without adding whitespace for formatting marks; keep hard breaks and block boundaries.
  SELECT coalesce(string_agg(concat_ws(' ', block #>> '{attrs,filename}',
    (SELECT string_agg(CASE child->>'type'
      WHEN 'hardBreak' THEN E'\n' ELSE child->>'text' END, '' ORDER BY position)
      FROM jsonb_array_elements(block->'content') WITH ORDINALITY AS children(child, position))
    ), ' ' ORDER BY ordinal), '')
  FROM jsonb_path_query(document,
    'strict $.doc.** ? (@.type == "paragraph" || @.type == "heading" || @.type == "codeBlock")',
    silent => true
  ) WITH ORDINALITY AS blocks(block, ordinal)
$$;--> statement-breakpoint
-- Earlier Bun/Drizzle writers encoded Source metadata as a JSONB string.
-- Restore the object before indexing; current writers use native JSONB objects.
UPDATE "item_source" SET "metadata" = ("metadata" #>> '{}')::jsonb
WHERE jsonb_typeof("metadata") = 'string';--> statement-breakpoint
-- Index builds take place with writers stopped, in the same migration transaction.
-- Drizzle’s transactional migrator cannot run CREATE INDEX CONCURRENTLY.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "asset_search_fts_idx" ON "asset" USING gin (to_tsvector('simple'::regconfig, library_search_text("filename"))) WHERE "asset"."encoding" IS NOT NULL;--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "asset_search_trgm_idx" ON "asset" USING gin (library_search_text("filename") gin_trgm_ops) WHERE "asset"."encoding" IS NOT NULL;--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "collection_search_fts_idx" ON "collection" USING gin (to_tsvector('simple'::regconfig, library_search_text("name", "description")));--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "collection_search_trgm_idx" ON "collection" USING gin (library_search_text("name", "description") gin_trgm_ops);--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "item_search_fts_idx" ON "item" USING gin (to_tsvector('simple'::regconfig, library_search_text("title", library_search_tags("tags"), left("description", 20000), library_search_content("content"))));--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "item_search_trgm_idx" ON "item" USING gin (library_search_text("title", library_search_tags("tags"), left("description", 20000), library_search_content("content")) gin_trgm_ops);--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "source_search_fts_idx" ON "item_source" USING gin (to_tsvector('simple'::regconfig, library_search_text("url", "project", "commit", "document", "metadata"->>'title', "metadata"->>'description', "metadata"->>'site')));--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "source_search_trgm_idx" ON "item_source" USING gin (library_search_text("url", "project", "commit", "document", "metadata"->>'title', "metadata"->>'description', "metadata"->>'site') gin_trgm_ops);