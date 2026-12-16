SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
CREATE TABLE "item_region_comment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"item_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"x" double precision NOT NULL,
	"y" double precision NOT NULL,
	"width" double precision NOT NULL,
	"height" double precision NOT NULL,
	"text" text NOT NULL,
	"created_revision" bigint NOT NULL,
	CONSTRAINT "item_region_comment_bounds" CHECK ("item_region_comment"."x" >= 0 AND "item_region_comment"."y" >= 0 AND "item_region_comment"."width" > 0 AND "item_region_comment"."height" > 0
        AND "item_region_comment"."x" + "item_region_comment"."width" <= 1 AND "item_region_comment"."y" + "item_region_comment"."height" <= 1)
);
--> statement-breakpoint
ALTER TABLE "item_region_comment" ADD CONSTRAINT "item_region_comment_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_region_comment" ADD CONSTRAINT "item_region_comment_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_region_comment_item_idx" ON "item_region_comment" USING btree ("item_id","created_revision");
