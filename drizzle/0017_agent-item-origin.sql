SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
-- A nullable inline FK on a new column requires no validation scan.
-- squawk-ignore adding-foreign-key-constraint
ALTER TABLE "item" ADD COLUMN "created_by_connection_id" text CONSTRAINT "item_created_by_connection_id_apikey_id_fk" REFERENCES "public"."apikey"("id");--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "agent_observation" text;
