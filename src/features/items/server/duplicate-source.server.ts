import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { user } from "@/db/schema/auth";
import { item, itemSource } from "@/db/schema/items";
import { membershipPaths } from "@/features/collections/public.server";
import type { DuplicateSourceMatch } from "@/features/items/duplicate-source";

// Compare resource URLs, not fragment locations. WHATWG URL handles host casing,
// default ports and dot segments; path case, query and scheme remain significant.
export const normalizeSourceUrl = (original: string) => {
  const url = new URL(original);
  url.hash = "";
  return url.href;
};

export const enforceDuplicateSource = async (
  tx: DatabaseTransaction,
  ownerId: string,
  urls: string[],
  allowDuplicate: boolean | undefined
) => {
  if (urls.length === 0) {
    return;
  }
  // Serialize URL publication for this owner, including intentional duplicates.
  // The same owner lock protects Collection hierarchy writes.
  await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ownerId))
    .for("update");
  if (allowDuplicate === true) {
    return;
  }
  const normalized = [...new Set(urls.map(normalizeSourceUrl))];
  const sources = await tx
    .select({
      id: item.id,
      title: item.title,
      lifecycle: item.lifecycle,
      url: itemSource.url,
    })
    .from(item)
    .innerJoin(itemSource, eq(item.id, itemSource.itemId))
    .where(
      and(
        eq(item.ownerId, ownerId),
        inArray(item.lifecycle, ["active", "archived"]),
        inArray(itemSource.normalizedUrl, normalized)
      )
    )
    .orderBy(asc(item.id), asc(itemSource.url));
  const matches = new Map<string, DuplicateSourceMatch>();
  for (const { id, title, lifecycle, url } of sources) {
    if (url === null || lifecycle === "trashed") {
      continue;
    }
    const existing = matches.get(id);
    if (existing) {
      if (!existing.sourceUrls.includes(url)) {
        existing.sourceUrls.push(url);
      }
    } else {
      matches.set(id, {
        id,
        title,
        lifecycle,
        sourceUrls: [url],
        collectionPaths: [],
      });
    }
  }
  if (matches.size) {
    const paths = await membershipPaths(tx, ownerId, [...matches.keys()]);
    for (const match of matches.values()) {
      match.collectionPaths = paths.get(match.id) ?? [];
    }
    throw new ORPCError("CONFLICT", {
      message: "An Item with this Source already exists.",
      data: { matches: [...matches.values()] },
    });
  }
};
