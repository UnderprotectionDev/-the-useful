SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "usage" text;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "scope" text;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "agent_description" text;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "agent_description_origin" text;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "updated_at" timestamp with time zone;
