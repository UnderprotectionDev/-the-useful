SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
ALTER TABLE "membership" ADD COLUMN "created_at" timestamp (3) with time zone DEFAULT now() NOT NULL;