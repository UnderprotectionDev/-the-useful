import { and, eq, inArray } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { collection } from "@/db/schema/collections";
import { guidanceFields as guidanceFieldNames } from "@/features/collections/schemas";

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

  const takeWithinBudget = (text: string) => {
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
    if (!row || guidanceFieldNames.every(({ name }) => !row[name])) {
      continue;
    }
    if (remaining === 0) {
      omittedCount += 1;
      continue;
    }
    const texts = {
      purpose: takeWithinBudget(row.purpose),
      description: takeWithinBudget(row.description),
      notes: takeWithinBudget(row.notes),
    };
    entries.unshift({
      id: row.id,
      name: row.name,
      ...texts,
      truncated: guidanceFieldNames.some(
        ({ name }) => texts[name] !== row[name]
      ),
    });
  }
  return { entries, omittedCount };
};
