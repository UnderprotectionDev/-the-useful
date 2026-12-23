import type { ParserOptions } from "prosemirror-highlight";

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
  return (options: ParserOptions) => {
    if (options.content.includes("\r")) {
      return [];
    }
    try {
      const decorations = parser({ ...options, language: loaded.lang });
      return Array.isArray(decorations) ? decorations : [];
    } catch {
      return [];
    }
  };
};
