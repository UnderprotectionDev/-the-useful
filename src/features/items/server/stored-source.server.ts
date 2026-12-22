import { isDeepStrictEqual } from "node:util";

import { eq } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { itemSource } from "@/db/schema/items";
import type { ContentDocument } from "@/features/items/content/schema";
import { explicitLinks } from "@/features/items/content/serialization";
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

type Sources = NonNullable<CaptureInput["sources"]>;

export const appendLinkSources = (
  sources: Sources,
  links: string[]
): Sources => {
  const urls = new Set(
    sources.flatMap(({ url }) =>
      url === undefined ? [] : [normalizeSourceUrl(url)]
    )
  );
  const result = [...sources];
  for (const url of links) {
    const normalized = normalizeSourceUrl(url);
    if (!urls.has(normalized)) {
      result.push({ url });
      urls.add(normalized);
    }
  }
  return result;
};

export const syncItemSources = async (
  tx: DatabaseTransaction,
  id: string,
  sources: Sources | undefined,
  before: ContentDocument,
  after?: ContentDocument
) => {
  const previousLinks = new Set(
    before.doc.content.flatMap(explicitLinks).map(normalizeSourceUrl)
  );
  const addedLinks =
    after?.doc.content
      .flatMap(explicitLinks)
      .filter((url) => !previousLinks.has(normalizeSourceUrl(url))) ?? [];
  if (sources === undefined && addedLinks.length === 0) {
    return { changed: false, linked: [] };
  }

  const previous = await tx
    .select(storedSourceFields)
    .from(itemSource)
    .where(eq(itemSource.itemId, id));
  if (sources === undefined) {
    const existing = previous.flatMap(({ url }) =>
      url === null ? [] : [{ url }]
    );
    const additions = appendLinkSources(existing, addedLinks).slice(
      existing.length
    );
    if (additions.length > 0) {
      await tx.insert(itemSource).values(
        additions.map(({ url }) => ({
          id: crypto.randomUUID(),
          itemId: id,
          url,
          normalizedUrl: url === undefined ? null : normalizeSourceUrl(url),
        }))
      );
    }
    return {
      changed: additions.length > 0,
      linked: additions.flatMap(({ url }) => url ?? []),
    };
  }
  const combined = appendLinkSources(sources, addedLinks);
  const next = combined.map(({ url, project, commit, document }) => ({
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
  return {
    changed,
    linked: combined.slice(sources.length).flatMap(({ url }) => url ?? []),
  };
};
