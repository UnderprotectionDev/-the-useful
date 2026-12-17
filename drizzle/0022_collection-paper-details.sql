SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
ALTER TABLE "collection" ADD COLUMN "notes_document" jsonb;--> statement-breakpoint
ALTER TABLE "collection" ADD COLUMN "note_item_ids" uuid[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "collection" ADD COLUMN "pinned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "collection" ADD COLUMN "created_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "collection" ALTER COLUMN "created_at" SET DEFAULT now();
