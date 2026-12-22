-- Run through the transactional migrator with application writers stopped.
SET LOCAL lock_timeout = '5s';--> statement-breakpoint
SET LOCAL statement_timeout = '30min';--> statement-breakpoint
CREATE TABLE "item_search" (
	"item_id" uuid PRIMARY KEY NOT NULL,
	"document" text NOT NULL,
	"vector" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, "document")) STORED
);
--> statement-breakpoint
CREATE FUNCTION library_item_search_document(title text, tags text[], description text, content jsonb)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT library_search_text(title, library_search_tags(tags), left(description, 20000), library_search_content(content))
$$;--> statement-breakpoint
INSERT INTO "item_search" (item_id, document)
SELECT id, library_item_search_document(title, tags, description, content) FROM "item";--> statement-breakpoint
CREATE FUNCTION library_refresh_item_search() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR
    (NEW.title, NEW.tags, NEW.description, NEW.content) IS DISTINCT FROM
    (OLD.title, OLD.tags, OLD.description, OLD.content)
  THEN
    INSERT INTO item_search (item_id, document)
    VALUES (NEW.id, library_item_search_document(NEW.title, NEW.tags, NEW.description, NEW.content))
    ON CONFLICT (item_id) DO UPDATE SET document = excluded.document
      WHERE item_search.document IS DISTINCT FROM excluded.document;
  END IF;
  RETURN NULL;
END
$$;--> statement-breakpoint
ALTER TABLE "item_search" ADD CONSTRAINT "item_search_item_id_item_id_fk"
  FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE cascade;--> statement-breakpoint
CREATE TRIGGER item_refresh_search
  AFTER INSERT OR UPDATE OF title, tags, description, content ON "item"
  FOR EACH ROW EXECUTE FUNCTION library_refresh_item_search();--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "item_search_document_fts_idx" ON "item_search" USING gin ("vector");--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "item_search_document_trgm_idx" ON "item_search" USING gin ("document" gin_trgm_ops);--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX "asset_search_fts_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX "asset_search_trgm_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX "collection_search_fts_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX "collection_search_trgm_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX "source_search_fts_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX "source_search_trgm_idx";--> statement-breakpoint
-- Each pair is added in one rewrite during the maintenance window.
-- squawk-ignore adding-field-with-default
ALTER TABLE "asset" ADD COLUMN "search_text" text GENERATED ALWAYS AS (CASE WHEN "encoding" IS NOT NULL THEN library_search_text("filename") END) STORED,
  -- squawk-ignore adding-field-with-default
  ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, CASE WHEN "encoding" IS NOT NULL THEN library_search_text("filename") END)) STORED;--> statement-breakpoint
-- squawk-ignore adding-field-with-default
ALTER TABLE "collection" ADD COLUMN "search_text" text GENERATED ALWAYS AS (library_search_text("name", "description")) STORED,
  -- squawk-ignore adding-field-with-default
  ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, library_search_text("name", "description"))) STORED;--> statement-breakpoint
-- squawk-ignore adding-field-with-default
ALTER TABLE "item_source" ADD COLUMN "search_text" text GENERATED ALWAYS AS (library_search_text("url", "project", "commit", "document", "metadata"->>'title', "metadata"->>'description', "metadata"->>'site')) STORED,
  -- squawk-ignore adding-field-with-default
  ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, library_search_text("url", "project", "commit", "document", "metadata"->>'title', "metadata"->>'description', "metadata"->>'site'))) STORED;--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "item_owner_lifecycle_created_id_idx" ON "item" USING btree ("owner_id","lifecycle","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST,"item_type","validity");--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "item_asset_asset_idx" ON "item_asset" USING btree ("asset_id");--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "item_region_comment_asset_idx" ON "item_region_comment" USING btree ("asset_id");--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "item_retained_asset_asset_idx" ON "item_retained_asset" USING btree ("asset_id");--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "item_source_item_id_idx" ON "item_source" USING btree ("item_id","id");--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "asset_search_fts_idx" ON "asset" USING gin ("search_vector") WHERE "asset"."encoding" IS NOT NULL;--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "asset_search_trgm_idx" ON "asset" USING gin ("search_text" gin_trgm_ops) WHERE "asset"."encoding" IS NOT NULL;--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "collection_search_fts_idx" ON "collection" USING gin ("search_vector");--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "collection_search_trgm_idx" ON "collection" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "source_search_fts_idx" ON "item_source" USING gin ("search_vector");--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "source_search_trgm_idx" ON "item_source" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX "item_search_fts_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX "item_search_trgm_idx";--> statement-breakpoint
ALTER TABLE "item_verification" ADD COLUMN "reinstatable" boolean DEFAULT false NOT NULL;
