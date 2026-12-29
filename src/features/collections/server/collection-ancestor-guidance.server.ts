import { and, eq, inArray } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { collection } from "@/db/schema/collections";

import { guidanceFields } from "./collection-lookup.server";

const ancestorTextLimit = 8000;

export const readAncestorGuidance = async (
  tx: DatabaseTransaction,
  ownerId: string,
  ancestorIds: string[]
) => {
  const rows = ancestorIds.length
    ? await tx
        .select({
          id: collection.id,
          name: collection.name,
          purpose: guidanceFields.purpose,
          description: guidanceFields.description,
          notes: guidanceFields.notes,
        })
        .from(collection)
        .where(
          and(
            eq(collection.ownerId, ownerId),
            inArray(collection.id, ancestorIds)
          )
        )
    : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const entries = [];
  let remaining = ancestorTextLimit;
  let omittedCount = 0;

  const takeText = (text: string) => {
    let end = 0;
    for (const character of text) {
      if (remaining === 0) {
        break;
      }
      remaining -= 1;
      end += character.length;
    }
    return text.slice(0, end);
  };

  for (let index = ancestorIds.length - 1; index >= 0; index -= 1) {
    const id = ancestorIds[index];
    const row = id === undefined ? undefined : byId.get(id);
    if (!row || !(row.purpose || row.description || row.notes)) {
      continue;
    }
    if (remaining === 0) {
      omittedCount += 1;
      continue;
    }
    const purpose = takeText(row.purpose);
    const description = takeText(row.description);
    const notes = takeText(row.notes);
    entries.unshift({
      id: row.id,
      name: row.name,
      purpose,
      description,
      notes,
      truncated:
        purpose !== row.purpose ||
        description !== row.description ||
        notes !== row.notes,
    });
  }
  return { entries, omittedCount };
};
