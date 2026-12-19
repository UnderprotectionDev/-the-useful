SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
CREATE TABLE "trashed_membership_removal" (
	"item_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"path" text NOT NULL,
	CONSTRAINT "trashed_membership_removal_item_id_collection_id_pk" PRIMARY KEY("item_id","collection_id")
);
--> statement-breakpoint
ALTER TABLE "trashed_membership_removal" ADD CONSTRAINT "trashed_membership_removal_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE cascade ON UPDATE no action;
