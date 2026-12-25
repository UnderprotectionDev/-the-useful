import { sql } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { collection } from "@/db/schema/collections";
import { item } from "@/db/schema/items";
import { containsText, searchText } from "@/db/schema/search-expressions";
import type { WebSearchInput } from "@/features/search/schemas";
import { searchTerms } from "@/lib/search-terms";

import { searchLibrary } from "./search.server";

// Trigram similarity at which "pricng" still means "pricing" while unrelated
// short words do not.
const minimumSimilarity = 0.35;
// Names of code hold several words: useDebouncedValue is found by "debouce".
const camelWords = (name: SQLWrapper) =>
  sql`regexp_replace(${name}, '([[:lower:][:digit:]])([[:upper:]])', '\\1 \\2', 'g')`;
const closestWord = z.object({ word: z.string() }).array();

// A search without results may be one typo away from the owner's own words:
// each word that no title or Collection name holds becomes the closest one
// that does. Words close to none of them are left out when the whole query still
// finds nothing. Offered only when it finds something.
export const suggestQuery = async (
  ownerId: string,
  input: WebSearchInput
): Promise<string | undefined> => {
  const db = getDatabase();
  if (!db) {
    return undefined;
  }
  const words = await Promise.all(
    searchTerms(input.query).map(async (term) => {
      const text = sql`library_search_text(${term})`;
      const rows = await db.execute(sql`
        SELECT word FROM (
          SELECT DISTINCT regexp_split_to_table(name, '[^[:alnum:]]+') AS word FROM (
            SELECT ${searchText(item.title)} AS name FROM ${item}
            WHERE ${item.ownerId} = ${ownerId} AND ${item.lifecycle} <> 'trashed'
            UNION SELECT ${searchText(camelWords(item.title))} FROM ${item}
            WHERE ${item.ownerId} = ${ownerId} AND ${item.lifecycle} <> 'trashed'
            UNION SELECT ${searchText(collection.name)} FROM ${collection}
            WHERE ${collection.ownerId} = ${ownerId}
          ) names
        ) words
        WHERE length(word) > 2 AND (
          ${containsText(sql`word`, term)}
          OR similarity(word, ${text}) >= ${minimumSimilarity}
        )
        ORDER BY ${containsText(sql`word`, term)} DESC, similarity(word, ${text}) DESC, word
        LIMIT 1
      `);
      const [closest] = closestWord.parse(rows);
      return {
        known: closest !== undefined,
        word:
          closest === undefined ||
          closest.word.includes(term.toLocaleLowerCase("en"))
            ? term
            : closest.word,
      };
    })
  );
  const asked = searchTerms(input.query).join(" ");
  const offer = async (chosen: typeof words) => {
    const query = chosen.map(({ word }) => word).join(" ");
    if (query === "" || query === asked) {
      return null;
    }
    const { items, collections } = await searchLibrary(ownerId, {
      ...input,
      query,
      presentation: false,
    });
    return items.length + collections.length > 0 ? query : null;
  };
  return (
    (await offer(words)) ??
    (await offer(words.filter(({ known }) => known))) ??
    undefined
  );
};
