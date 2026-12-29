import { mcp } from "@orpc/mcp";
import { z } from "zod";

import { ancestorGuidanceAdvice } from "@/features/agent-access/public.server";
import {
  collectionGuidance,
  collectionId,
  collectionLookupName,
  collectionName,
  collectionSummary,
  collectionView,
} from "@/features/collections/schemas";
import {
  agentSuccessorSummaryGuidance,
  asAgentSummary,
  listItemSuccessors,
  summarizeItemSuccessors,
} from "@/features/items/public.server";
import {
  agentSuccessorSummary,
  browseItemPage,
  itemPageInput,
} from "@/features/items/schemas";
import {
  agentCreateProcedure,
  agentReadProcedure,
} from "@/server/access/agent-procedure.server";

import { listCollections, openCollection } from "./collection-discovery.server";
import {
  findSibling,
  insertCollection,
  withHierarchyLock,
} from "./collection-hierarchy.server";
import { requireCollection } from "./collection-lookup.server";

const collectionCandidate = collectionSummary.extend({
  description: z.string(),
  path: z.array(z.string()),
});

export const agentCollections = {
  create_collection: agentCreateProcedure
    .meta(
      mcp.tool({
        description:
          "Create a child Collection under an existing Collection or Space ID. Provide a name and optionally a description. If a sibling already has that name, return its ID with created=false. Use only when explicitly requested by the user.",
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      })
    )
    .input(
      z.strictObject({
        parentId: collectionId,
        name: collectionName,
        description: collectionGuidance.shape.description.optional(),
      })
    )
    .output(collectionSummary.extend({ created: z.boolean() }))
    .handler(
      async ({ context, input }) =>
        await withHierarchyLock(context.ownerId, async (hierarchy) => {
          await requireCollection(hierarchy, input.parentId);
          const existing = await findSibling(
            hierarchy,
            input.parentId,
            input.name
          );
          if (existing) {
            return { ...existing, created: false };
          }
          const created = await insertCollection(hierarchy, {
            ...input,
            createdByConnectionId: context.connectionId,
          });
          return { ...created, created: true };
        })
    ),
  list_collections: agentReadProcedure
    .meta(
      mcp.tool({
        description:
          "List Spaces or, with a parentId, one Collection's direct children. Returns their IDs, paths and short descriptions. Start at page 0 and increment page while hasNext is true. Use only when explicitly requested by the user.",
        annotations: { readOnlyHint: true },
      })
    )
    .input(
      itemPageInput.strict().extend({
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
          `Open one Collection by ID or exact name to read its guidance, default view, direct children and short summaries of direct Active Items. Start at itemPage 0 and increment while hasMoreItems is true. Use list_collections with this Collection's ID as parentId for more children. ${agentSuccessorSummaryGuidance} Use only when explicitly requested by the user. ` +
          `On page 0, use ancestorGuidance as context. ${ancestorGuidanceAdvice}`,
        annotations: { readOnlyHint: true },
      })
    )
    .input(
      z
        .strictObject({
          id: collectionId.optional(),
          name: collectionLookupName.optional(),
          itemPage: itemPageInput.shape.page,
        })
        .refine(
          ({ id, name }) => (id === undefined) !== (name === undefined),
          "Provide exactly one of id or name."
        )
    )
    .output(
      collectionSummary.extend({
        ...collectionGuidance.omit({ revision: true }).shape,
        path: collectionCandidate.shape.path,
        ancestorGuidance: z
          .object({
            entries: collectionGuidance
              .omit({ revision: true })
              .extend({
                id: collectionId,
                name: collectionLookupName,
                truncated: z.boolean(),
              })
              .array(),
            omittedCount: z.int().nonnegative(),
          })
          .nullable(),
        defaultView: collectionView,
        children: collectionCandidate.array(),
        hasMoreChildren: z.boolean(),
        items: browseItemPage.shape.items.element
          .omit({ previewAssetId: true })
          .extend(agentSuccessorSummary.shape)
          .array(),
        hasMoreItems: z.boolean(),
      })
    )
    .handler(async ({ context, input }) => {
      const opened = await openCollection(context.ownerId, input);
      const successors = await listItemSuccessors(
        context.ownerId,
        opened.items.map(({ id }) => id)
      );
      return {
        ...opened,
        items: opened.items.map((entry) =>
          asAgentSummary({
            ...entry,
            ...summarizeItemSuccessors(successors.get(entry.id)),
          })
        ),
      };
    }),
};
