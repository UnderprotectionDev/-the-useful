SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
CREATE TYPE "public"."collection_view" AS ENUM('list', 'gallery');--> statement-breakpoint
ALTER TABLE "collection" ADD COLUMN "default_view" "collection_view" DEFAULT 'list' NOT NULL;--> statement-breakpoint
-- The Drizzle migration is transactional; bound the write lock during the single-owner maintenance window.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "membership_collection_item_idx" ON "membership" USING btree ("collection_id","item_id");
