SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
-- PostgreSQL skips the validation scan for an inline FK on a new column without a default.
-- squawk-ignore adding-foreign-key-constraint
ALTER TABLE "collection" ADD COLUMN "created_by_connection_id" text CONSTRAINT "collection_created_by_connection_id_apikey_id_fk" REFERENCES "public"."apikey"("id");
