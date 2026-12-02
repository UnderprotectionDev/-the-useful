SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
CREATE TYPE "public"."relationship_type" AS ENUM('related to', 'derived from', 'implements', 'alternative to', 'supersedes');--> statement-breakpoint
CREATE TABLE "relationship" (
	"source_item_id" uuid NOT NULL,
	"target_item_id" uuid NOT NULL,
	"type" "relationship_type" NOT NULL,
	"origin" text DEFAULT 'user' NOT NULL,
	CONSTRAINT "relationship_source_item_id_target_item_id_type_pk" PRIMARY KEY("source_item_id","target_item_id","type"),
	CONSTRAINT "relationship_distinct_items" CHECK ("relationship"."source_item_id" <> "relationship"."target_item_id")
);
--> statement-breakpoint
ALTER TABLE "relationship" ADD CONSTRAINT "relationship_source_item_id_item_id_fk" FOREIGN KEY ("source_item_id") REFERENCES "public"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relationship" ADD CONSTRAINT "relationship_target_item_id_item_id_fk" FOREIGN KEY ("target_item_id") REFERENCES "public"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "relationship_target_idx" ON "relationship" USING btree ("target_item_id");
