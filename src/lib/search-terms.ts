// A query is matched word by word, so half-remembered words find an Item in
// any order and across its fields. Path separators and bare punctuation only
// join words.
const termLimit = 8;

export const searchTerms = (query: string): string[] => {
  const words = [
    ...new Set(
      query.split(/[\s/›]+/u).filter((word) => /[\p{L}\p{N}]/u.test(word))
    ),
  ];
  if (words.length === 0) {
    return query === "" ? [] : [query];
  }
  // The rest of a pasted sentence stays one term, so its cost stays bounded.
  return words.length > termLimit
    ? [...words.slice(0, termLimit - 1), words.slice(termLimit - 1).join(" ")]
    : words;
};

// Finds the whole query first, then its words.
export const searchPattern = (query: string, flags = "iu") =>
  new RegExp(
    [query, ...searchTerms(query)].map((term) => RegExp.escape(term)).join("|"),
    flags
  );
