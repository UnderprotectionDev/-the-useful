SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
ALTER TABLE "item" ADD COLUMN "agent_asset_ids" uuid[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
UPDATE "item" AS entry
SET "agent_asset_ids" = ARRAY(
  SELECT DISTINCT ref.asset_id
  FROM jsonb_array_elements(entry.content->'doc'->'content') WITH ORDINALITY AS block(node, position)
  JOIN "item_asset" AS ref
    ON ref.item_id = entry.id AND ref.asset_id::text = block.node->'attrs'->>'assetId'
  WHERE block.position - 1 = ANY(entry.agent_content_blocks)
    AND block.node->>'type' IN ('image', 'file')
  ORDER BY ref.asset_id
)
WHERE entry.created_by_connection_id IS NOT NULL
  AND cardinality(entry.agent_content_blocks) > 0;
