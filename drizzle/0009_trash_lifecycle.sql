SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "previous_lifecycle" "item_lifecycle";--> statement-breakpoint
-- The pre-migration application cannot create Trashed Items. Install and validate
-- the new invariant in one transaction, with bounded lock and statement timeouts.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "item" ADD CONSTRAINT "item_previous_lifecycle" CHECK (CASE WHEN "item"."lifecycle" = 'trashed'
    THEN "item"."previous_lifecycle" IS NOT NULL AND "item"."previous_lifecycle" IN ('active', 'archived')
    ELSE "item"."previous_lifecycle" IS NULL END);
