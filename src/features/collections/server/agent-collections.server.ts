import { mcp } from "@orpc/mcp";
import { z } from "zod";

import {
  collectionGuidance,
  collectionId,
  collectionLookupName,
  collectionName,
  collectionSummary,
  collectionView,
} from "@/features/collections/schemas";
import {
  asAgentSuccessor,
  listItemSuccessors,
} from "@/features/items/public.server";
import {
  agentItemSuccessor,
  browseItemPage,
  itemPageInput,
  listedSuccessors,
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
          "Open one Collection by ID or exact name to read its guidance, default view, direct children and short summaries of direct Active Items. Start at itemPage 0 and increment while hasMoreItems is true. Use list_collections with this Collection's ID as parentId for more children. supersededBy names up to 3 Items that replace an Item and supersededByCount counts all of them. Read a successor by its ID and compare its scope with the task before relying on the older Item. Attribute a link with an agent origin to that Agent connection, not to the user's decision. If a conflict affects the outcome, ask the user. Use only when explicitly requested by the user.",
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
        defaultView: collectionView,
        children: collectionCandidate.array(),
        hasMoreChildren: z.boolean(),
        items: browseItemPage.shape.items.element
          .omit({ previewAssetId: true })
          .extend({
            supersededBy: agentItemSuccessor.array().max(listedSuccessors),
            supersededByCount: z.int(),
          })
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
        items: opened.items.map((entry) => {
          const supersededBy = successors.get(entry.id) ?? [];
          return {
            ...entry,
            supersededBy: supersededBy
              .slice(0, listedSuccessors)
              .map(asAgentSuccessor),
            supersededByCount: supersededBy.length,
          };
        }),
      };
    }),
};
