SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
CREATE TABLE "item_retained_asset" (
	"item_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	CONSTRAINT "item_retained_asset_item_id_asset_id_pk" PRIMARY KEY("item_id","asset_id")
);
--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "compatibility" text;--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "revision" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "item_retained_asset" ADD CONSTRAINT "item_retained_asset_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_retained_asset" ADD CONSTRAINT "item_retained_asset_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id") ON DELETE no action ON UPDATE no action;