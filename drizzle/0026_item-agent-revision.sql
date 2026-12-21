SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "agent_title" text;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "agent_summary" text;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "agent_revised_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "agent_revision_files" text[] DEFAULT '{}' NOT NULL;
