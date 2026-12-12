import { mcp } from "@orpc/mcp";
import { z } from "zod";

import { itemDetail } from "@/features/items/schemas";
import { agentReadProcedure } from "@/server/access/agent-procedure.server";

import { readLibraryItemDetail } from "./detail.server";

export const readItemTool = agentReadProcedure
  .meta(
    mcp.tool({
      description:
        "Read one selected Item by UUID, including its Content, notes, Sources, metadata, verification history and Relationships. A known Archived Item can be opened directly. Use a Relationship endpoint's ID to read that Item separately. Use only when explicitly requested by the user.",
      annotations: { readOnlyHint: true },
    })
  )
  .input(z.strictObject({ id: z.uuid() }))
  .output(itemDetail)
  .handler(
    async ({ input: { id }, context }) =>
      await readLibraryItemDetail(context.ownerId, id)
  );
