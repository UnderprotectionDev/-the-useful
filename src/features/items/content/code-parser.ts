import type { Parser } from "prosemirror-highlight";

import { loadGrammar, shikiThemes } from "@/lib/highlighter";

// Returns a prosemirror-highlight parser for the editor's code blocks, or null
// for a language without a listed grammar.
export const loadCodeParser = async (language: string) => {
  const loaded = await loadGrammar(language);
  if (!loaded || loaded.lang === "ansi") {
    return null;
  }
  const { createParser } = await import("prosemirror-highlight/shiki");
  const parser = createParser(loaded.shiki, {
    themes: shikiThemes,
    defaultColor: false,
  });
  // The package adapter advances one character per line break. Preserve CR
  // (including mixed line endings) in the document, without wrong offsets.
  const parse: Parser = (options): ReturnType<Parser> =>
    options.content.includes("\r")
      ? []
      : parser({ ...options, language: loaded.lang });
  return parse;
};
