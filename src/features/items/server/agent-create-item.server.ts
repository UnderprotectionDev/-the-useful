import { mcp } from "@orpc/mcp";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { duplicateSourceData } from "@/features/items/duplicate-source";
import { agentCreateItemInput } from "@/features/items/schemas";
import { agentCreateProcedure } from "@/server/access/agent-procedure.server";

import { captureItem } from "./capture.server";

export const createItemTool = agentCreateProcedure
  .meta(
    mcp.tool({
      description:
        "Create a URL or text Item only on the user's explicit request. For a named Collection, use open_collection to resolve its ID. If the name is ambiguous or no Collection matches, ask the user which Collection to use before calling this tool. If lookup is unavailable, ask the user for the Collection ID. Omit collectionId when the user requested Inbox or provided no destination. Set allowDuplicate only when the user explicitly asks for a separate Item after a duplicate Source is reported. Agent descriptions and technical observations are saved with Agent Origin.",
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    })
  )
  .errors({
    CONFLICT: { data: z.object({ existingItemIds: z.array(z.uuid()).min(1) }) },
  })
  .input(agentCreateItemInput)
  .output(z.object({ created: z.literal(true), id: z.uuid() }))
  .handler(async ({ input, context, errors }) => {
    const { title, content, collectionId, itemType, allowDuplicate } = input;
    try {
      const { id } = await captureItem(
        context.ownerId,
        {
          title,
          content,
          itemType,
          allowDuplicate,
          collectionIds: collectionId === undefined ? [] : [collectionId],
        },
        {
          connectionId: context.connectionId,
          origin: `agent:${context.connectionName}`,
          description: input.agentDescription,
          observation: input.agentObservation,
        }
      );
      return { created: true, id };
    } catch (error) {
      if (!(error instanceof ORPCError) || error.code !== "CONFLICT") {
        throw error;
      }
      const duplicate = duplicateSourceData.safeParse(error.data);
      if (!duplicate.success) {
        throw error;
      }
      throw errors.CONFLICT({
        message:
          "An Item with this Source already exists. Ask the user before creating a separate Item.",
        data: { existingItemIds: duplicate.data.matches.map(({ id }) => id) },
      });
    }
  });
