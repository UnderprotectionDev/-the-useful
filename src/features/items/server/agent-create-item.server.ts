import { mcp } from "@orpc/mcp";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { duplicateSourceData } from "@/features/items/duplicate-source";
import { agentCreateProcedure } from "@/server/access/agent-procedure.server";

import { agentCreateItemInput } from "./agent-create-input.server";
import { agentContentDocument } from "./agent-markdown.server";
import { captureItem, captureUploadedItem } from "./capture.server";

export const createItemTool = agentCreateProcedure
  .meta(
    mcp.tool({
      description:
        "Create an Item only on the user's explicit request. For a named Collection, use open_collection to resolve its ID. If the name is ambiguous or no Collection matches, ask the user which Collection to use before calling this tool. If lookup is unavailable, ask the user for the Collection ID. Use collectionId for one destination or collectionIds for multiple destinations. Omit both for Inbox. Set format to markdown on a text Content entry to write headings, lists and emphasis; other text is kept exactly. Put a one- or two-sentence summary in summary; it appears under the title. Send code as a code Content entry and known provenance as Sources. Copy external content into the Library only when its access permissions and source terms allow storing it; otherwise save a link. To attach files, first POST one multipart/form-data batch to /api/agent/uploads on the MCP origin using the same Agent connection's Bearer credential from the environment. Send one text field paths (JSON array of relative paths) and one file field named files for each path, in matching order. Supply the returned uploadBatchId and reference every returned assetId exactly once as a Content entry with kind attachment. A failed transfer requires a fresh complete upload. Tags and outgoing Relationships apply to the new Item only. Set allowDuplicate only when the user explicitly asks for a separate Item after a duplicate Source is reported. Agent descriptions and technical observations are saved with Agent Origin.",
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
  .output(
    z.object({
      created: z.literal(true),
      id: z.uuid(),
      revision: z.number().int().nonnegative(),
    })
  )
  .handler(async ({ input, context, errors }) => {
    const {
      title,
      content,
      collectionId,
      collectionIds,
      itemType,
      allowDuplicate,
      uploadBatchId,
    } = input;
    const fields = {
      title,
      itemType,
      allowDuplicate,
      collectionIds:
        collectionIds ?? (collectionId === undefined ? [] : [collectionId]),
      tags: input.tags,
      sources: input.sources,
    };
    const attribution = {
      connectionId: context.connectionId,
      origin: `agent:${context.connectionName}` as const,
      summary: input.summary,
      description: input.agentDescription,
      observation: input.agentObservation,
      relationships: input.relationships,
    };
    try {
      if (uploadBatchId !== undefined) {
        const { id, revision } = await captureUploadedItem(
          context.ownerId,
          uploadBatchId,
          content,
          fields,
          attribution
        );
        return { created: true, id, revision };
      }
      const basicContent = content.filter(
        (entry) => entry.kind !== "attachment"
      );
      if (basicContent.length !== content.length) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Upload the complete batch before attaching files.",
        });
      }
      const { id, revision } = await captureItem(
        context.ownerId,
        {
          ...fields,
          content: { document: agentContentDocument(basicContent), files: [] },
        },
        attribution
      );
      return { created: true, id, revision };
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
