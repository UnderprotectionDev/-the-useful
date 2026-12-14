SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "agent_edit_locked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Before Agent revisions, only Owner Item changes could advance Revision.
UPDATE "item" AS entry
SET "agent_edit_locked" = true
WHERE entry.created_by_connection_id IS NOT NULL
  AND (
    entry.revision <> 0
    OR entry.updated_at IS DISTINCT FROM entry.created_at
    OR entry.lifecycle <> 'active'
    OR entry.maturity <> 'raw'
    OR entry.validity <> 'unspecified'
    OR entry.stance <> 'unspecified'
    OR entry.notes <> ''
    OR entry.description IS NOT NULL
    OR entry.usage IS NOT NULL
    OR entry.scope IS NOT NULL
    OR entry.compatibility IS NOT NULL
    OR EXISTS (
      SELECT 1 FROM "item_verification" AS evidence
      WHERE evidence.item_id = entry.id AND evidence.origin = 'user'
    )
  );
