SET LOCAL lock_timeout = '5s';--> statement-breakpoint
SET LOCAL statement_timeout = '30s';--> statement-breakpoint
-- Validate the former format before converting. Any failure rolls back this migration.
LOCK TABLE "item", "item_content" IN ACCESS EXCLUSIVE MODE;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (
      SELECT item_id, asset_id,
        CASE jsonb_typeof(content) WHEN 'string' THEN (content #>> '{}')::jsonb ELSE content END AS content
      FROM "item_content"
    ) c
    JOIN "item" i ON i.id = c.item_id
    LEFT JOIN "asset" a ON a.id = c.asset_id
    WHERE (
      CASE WHEN jsonb_typeof(c.content) <> 'object' THEN FALSE ELSE
      CASE c.content->>'kind'
        WHEN 'text' THEN
          jsonb_typeof(c.content->'text') = 'string'
          AND length(c.content->>'text') BETWEEN 1 AND 1000000
          AND c.content - ARRAY['kind','text'] = '{}'::jsonb
          AND c.asset_id IS NULL
        WHEN 'code' THEN
          jsonb_typeof(c.content->'text') = 'string'
          AND length(c.content->>'text') BETWEEN 1 AND 1000000
          AND (NOT c.content ? 'language' OR (jsonb_typeof(c.content->'language') = 'string' AND length(c.content->>'language') <= 100))
          AND (NOT c.content ? 'filename' OR (jsonb_typeof(c.content->'filename') = 'string' AND length(c.content->>'filename') <= 1024))
          AND (NOT c.content ? 'usage' OR (jsonb_typeof(c.content->'usage') = 'string' AND length(c.content->>'usage') <= 10000))
          AND c.content - ARRAY['kind','text','language','filename','usage'] = '{}'::jsonb
          AND c.asset_id IS NULL
        WHEN 'link' THEN
          jsonb_typeof(c.content->'url') = 'string'
          AND EXISTS (SELECT 1 FROM pg_temp.validated_legacy_content_urls v WHERE v.url = c.content->>'url')
          AND c.content - ARRAY['kind','url'] = '{}'::jsonb
          AND c.asset_id IS NULL
        ELSE
          c.content->>'kind' IN ('image', 'file')
          AND c.content - ARRAY['kind','assetId','filename','mediaType','size','relativePath'] = '{}'::jsonb
          AND jsonb_typeof(c.content->'filename') = 'string'
          AND jsonb_typeof(c.content->'mediaType') = 'string'
          AND jsonb_typeof(c.content->'size') = 'number'
          AND c.content->>'size' ~ '^[0-9]+$'
          AND (NOT c.content ? 'relativePath' OR (
            jsonb_typeof(c.content->'relativePath') = 'string'
            AND length(c.content->>'relativePath') BETWEEN 1 AND 4096
            AND position(chr(92) in c.content->>'relativePath') = 0
            AND position(':' in c.content->>'relativePath') = 0
            AND c.content->>'relativePath' !~ '(^|/)(\.?\.?)(/|$)'
          ))
          AND a.id::text = c.content->>'assetId'
          AND a.owner_id = i.owner_id
          AND a.filename = c.content->>'filename'
          AND a.media_type = c.content->>'mediaType'
      END END
    ) IS NOT TRUE
  ) OR EXISTS (
    SELECT 1 FROM "item" i WHERE NOT EXISTS (SELECT 1 FROM "item_content" c WHERE c.item_id = i.id)
  ) THEN
    RAISE EXCEPTION 'Invalid legacy Item Content; migration aborted';
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "content" jsonb;--> statement-breakpoint
UPDATE "item" i SET content = documents.content
FROM (
  SELECT item_id, jsonb_build_object('version', 1, 'doc',
    jsonb_build_object('type', 'doc', 'content', jsonb_agg(
      CASE content->>'kind'
        WHEN 'text' THEN jsonb_build_object('type', 'paragraph', 'content',
          jsonb_build_array(jsonb_build_object('type', 'text', 'text', content->'text')))
        WHEN 'code' THEN jsonb_build_object('type', 'codeBlock', 'attrs', content - ARRAY['kind','text'], 'content',
          jsonb_build_array(jsonb_build_object('type', 'text', 'text', content->'text')))
        WHEN 'link' THEN jsonb_build_object('type', 'linkBlock', 'attrs', content - 'kind')
        ELSE jsonb_build_object('type', content->'kind', 'attrs', content - 'kind')
      END ORDER BY position
    ))) AS content FROM (
    SELECT item_id, position,
      CASE jsonb_typeof(content) WHEN 'string' THEN (content #>> '{}')::jsonb ELSE content END AS content
    FROM "item_content"
  ) legacy GROUP BY item_id
) documents WHERE i.id = documents.item_id;--> statement-breakpoint
-- All Item writes are already paused by the migration lock; enforcing the
-- invariant and dropping the superseded representation are one atomic cutover.
-- squawk-ignore adding-not-nullable-field
ALTER TABLE "item" ALTER COLUMN "content" SET NOT NULL;--> statement-breakpoint
CREATE TABLE "item_asset" (
  "item_id" uuid NOT NULL,
  "asset_id" uuid NOT NULL,
  CONSTRAINT "item_asset_item_id_asset_id_pk" PRIMARY KEY("item_id","asset_id"),
  CONSTRAINT "item_asset_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE cascade,
  CONSTRAINT "item_asset_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id")
);--> statement-breakpoint
INSERT INTO "item_asset" SELECT DISTINCT item_id, asset_id FROM "item_content" WHERE asset_id IS NOT NULL;--> statement-breakpoint
-- squawk-ignore ban-drop-table
DROP TABLE "item_content";
