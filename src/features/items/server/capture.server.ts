import { ORPCError } from "@orpc/server";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item, itemContent, itemSource } from "@/db/schema/items";
import { withCaptureAsset } from "@/features/assets/public.server";
import { addInitialMemberships } from "@/features/collections/public.server";
import { duplicateSourceData } from "@/features/items/duplicate-source";
import { captureInput, capturedItem } from "@/features/items/schemas";
import type {
  CaptureInput,
  StoredContent,
  LinkMetadata,
} from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { enforceDuplicateSource } from "./duplicate-source.server";
import { readLinkMetadata } from "./link-metadata.server";

const publishCapture = async (
  ownerId: string,
  input: CaptureInput,
  content: StoredContent,
  metadata: LinkMetadata,
  persistAsset?: (tx: DatabaseTransaction) => Promise<void>
) => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return await db.transaction(async (tx) => {
    await enforceDuplicateSource(
      tx,
      ownerId,
      content.kind === "link" ? [content.url] : [],
      input.allowDuplicate
    );
    const id = crypto.randomUUID();
    const [created] = await tx
      .insert(item)
      .values({
        id,
        ownerId,
        title: input.title,
        itemType: input.itemType,
        stance: input.stance,
        tags: input.tags,
      })
      .returning();
    if (!created) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const collectionIds = await addInitialMemberships(
      tx,
      ownerId,
      id,
      input.collectionIds
    );
    await persistAsset?.(tx);
    const contents = await tx
      .insert(itemContent)
      .values({
        id: crypto.randomUUID(),
        itemId: id,
        position: 0,
        content,
        assetId: "assetId" in content ? content.assetId : null,
      })
      .returning({ content: itemContent.content });
    const sources =
      content.kind === "link"
        ? await tx
            .insert(itemSource)
            .values({
              id: crypto.randomUUID(),
              itemId: id,
              url: content.url,
              metadata,
            })
            .returning({ url: itemSource.url, metadata: itemSource.metadata })
        : [];
    return {
      ...created,
      origin: "user" as const,
      sources,
      content: contents.map((entry) => entry.content),
      collectionIds,
    };
  });
};

export const items = {
  capture: ownerProcedure
    .errors({ CONFLICT: { data: duplicateSourceData } })
    .input(captureInput)
    .output(capturedItem)
    .handler(async ({ input, context }) => {
      const ownerId = context.owner.id;
      const { content } = input;
      if ("file" in content) {
        return await withCaptureAsset(
          ownerId,
          content.file,
          async ({ persist, ...stored }) =>
            await publishCapture(ownerId, input, stored, {}, persist)
        );
      }
      const metadata =
        content.kind === "link" ? await readLinkMetadata(content.url) : {};
      return await publishCapture(ownerId, input, content, metadata);
    }),
};
