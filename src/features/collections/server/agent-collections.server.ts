import { mcp } from "@orpc/mcp";
import { z } from "zod";

import {
  collectionGuidance,
  collectionId,
  collectionName,
  collectionSummary,
  collectionView,
} from "@/features/collections/schemas";
import { browseItemPage, itemPageInput } from "@/features/items/schemas";
import { agentReadProcedure } from "@/server/access/agent-procedure.server";

import { listCollections, openCollection } from "./collection-discovery.server";

const collectionCandidate = collectionSummary.extend({
  description: z.string(),
  path: z.array(z.string()),
});

export const agentCollections = {
  list_collections: agentReadProcedure
    .meta(
      mcp.tool({
        description:
          "List Spaces or, with a parentId, one Collection's direct children. Returns their IDs, paths and short descriptions. Start at page 0 and increment page while hasNext is true. Use only when explicitly requested by the user.",
        annotations: { readOnlyHint: true },
      })
    )
    .input(
      itemPageInput.extend({
        parentId: collectionId.nullable().default(null),
      })
    )
    .output(
      z.object({
        collections: collectionCandidate.array(),
        hasNext: z.boolean(),
      })
    )
    .handler(
      async ({ context, input }) =>
        await listCollections(context.ownerId, input)
    ),
  open_collection: agentReadProcedure
    .meta(
      mcp.tool({
        description:
          "Open one Collection by ID, exact name or full path to read its guidance, default view, direct children and short summaries of direct Active Items. Start at itemPage 0 and increment while hasMoreItems is true. Use list_collections with this Collection's ID as parentId for more children. Use only when explicitly requested by the user.",
        annotations: { readOnlyHint: true },
      })
    )
    .input(
      z
        .strictObject({
          id: collectionId.optional(),
          name: collectionName.optional(),
          path: z
            .array(collectionName)
            .min(1)
            .describe("Ordered Collection names from the Space to the target.")
            .optional(),
          itemPage: itemPageInput.shape.page,
        })
        .refine(
          ({ id, name, path }) =>
            [id, name, path].filter((value) => value !== undefined).length ===
            1,
          "Provide exactly one of id, name or path."
        )
    )
    .output(
      collectionSummary.extend({
        ...collectionGuidance.omit({ revision: true }).shape,
        path: collectionCandidate.shape.path,
        defaultView: collectionView,
        children: collectionCandidate.array(),
        hasMoreChildren: z.boolean(),
        items: browseItemPage.shape.items.element
          .omit({ previewAssetId: true })
          .array(),
        hasMoreItems: z.boolean(),
      })
    )
    .handler(
      async ({ context, input }) => await openCollection(context.ownerId, input)
    ),
};
