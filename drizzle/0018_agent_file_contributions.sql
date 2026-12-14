SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
CREATE TABLE "agent_upload_batch" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL CONSTRAINT "agent_upload_batch_owner_id_user_id_fk" REFERENCES "public"."user"("id"),
	"connection_id" text NOT NULL,
	"asset_ids" uuid[] NOT NULL,
	"prepared" jsonb,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
-- Positions index one bounded Content document.
-- squawk-ignore prefer-bigint-over-int
ALTER TABLE "item" ADD COLUMN "agent_content_blocks" integer[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "agent_tags" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "relationship" ADD COLUMN "created_by_connection_id" text;--> statement-breakpoint
CREATE INDEX "agent_upload_batch_expiry_idx" ON "agent_upload_batch" USING btree ("owner_id","expires_at");
