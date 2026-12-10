SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
CREATE TABLE "item_verification" (
	"item_id" uuid NOT NULL,
	"revision" bigint NOT NULL,
	"scope" text NOT NULL,
	"version" text NOT NULL,
	"conditions" text NOT NULL,
	"date" date NOT NULL,
	"notes" text NOT NULL,
	"origin" text NOT NULL,
	"retired_at" timestamp with time zone,
	CONSTRAINT "item_verification_item_id_revision_pk" PRIMARY KEY("item_id","revision")
);
--> statement-breakpoint
ALTER TABLE "item_verification" ADD CONSTRAINT "item_verification_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "item_verification_current_idx" ON "item_verification" USING btree ("item_id") WHERE "item_verification"."retired_at" IS NULL;
