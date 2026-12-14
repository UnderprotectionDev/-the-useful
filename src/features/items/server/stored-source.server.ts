import { isDeepStrictEqual } from "node:util";

import { eq } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { itemSource } from "@/db/schema/items";
import type { CaptureInput } from "@/features/items/schemas";

import { normalizeSourceUrl } from "./duplicate-source.server";

export const storedSourceFields = {
  url: itemSource.url,
  project: itemSource.project,
  commit: itemSource.commit,
  document: itemSource.document,
  metadata: itemSource.metadata,
};

export const serializeStoredSource = ({
  project,
  commit,
  document,
  ...source
}: Pick<typeof itemSource.$inferSelect, keyof typeof storedSourceFields>) => ({
  ...source,
  ...(project === null ? {} : { project }),
  ...(commit === null ? {} : { commit }),
  ...(document === null ? {} : { document }),
});

export const replaceItemSources = async (
  tx: DatabaseTransaction,
  id: string,
  sources: NonNullable<CaptureInput["sources"]>
) => {
  const previous = await tx
    .select(storedSourceFields)
    .from(itemSource)
    .where(eq(itemSource.itemId, id));
  const next = sources.map(({ url, project, commit, document }) => ({
    url: url ?? null,
    project: project ?? null,
    commit: commit ?? null,
    document: document ?? null,
  }));
  const changed = !isDeepStrictEqual(
    previous.map(({ url, project, commit, document }) => ({
      url,
      project,
      commit,
      document,
    })),
    next
  );
  await tx.delete(itemSource).where(eq(itemSource.itemId, id));
  if (next.length > 0) {
    await tx.insert(itemSource).values(
      next.map((source) => ({
        ...source,
        id: crypto.randomUUID(),
        itemId: id,
        normalizedUrl:
          source.url === null ? null : normalizeSourceUrl(source.url),
        metadata:
          previous.find((old) => source.url !== null && old.url === source.url)
            ?.metadata ?? {},
      }))
    );
  }
  return changed;
};
