ALTER TABLE "item_source" ALTER COLUMN "url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "item_source" ADD COLUMN "project" text;--> statement-breakpoint
ALTER TABLE "item_source" ADD COLUMN "commit" text;--> statement-breakpoint
ALTER TABLE "item_source" ADD COLUMN "document" text;