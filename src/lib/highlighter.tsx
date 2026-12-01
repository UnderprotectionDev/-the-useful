import type { Parser } from "prosemirror-highlight";
import * as React from "react";
import { createHighlighterCore } from "shiki/core";
import type { GrammarState, HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

// Add the languages you need. Each one loads the first time it is used.
const languages = {
  bash: async () => await import("shiki/langs/shellscript.mjs"),
  css: async () => await import("shiki/langs/css.mjs"),
  diff: async () => await import("shiki/langs/diff.mjs"),
  html: async () => await import("shiki/langs/html.mjs"),
  javascript: async () => await import("shiki/langs/javascript.mjs"),
  json: async () => await import("shiki/langs/json.mjs"),
  jsx: async () => await import("shiki/langs/jsx.mjs"),
  markdown: async () => await import("shiki/langs/markdown.mjs"),
  python: async () => await import("shiki/langs/python.mjs"),
  sql: async () => await import("shiki/langs/sql.mjs"),
  tsx: async () => await import("shiki/langs/tsx.mjs"),
  typescript: async () => await import("shiki/langs/typescript.mjs"),
  yaml: async () => await import("shiki/langs/yaml.mjs"),
};

const aliases: Record<string, keyof typeof languages> = {
  js: "javascript",
  md: "markdown",
  py: "python",
  sh: "bash",
  shell: "bash",
  shellscript: "bash",
  ts: "typescript",
  yml: "yaml",
  zsh: "bash",
};

let highlighter: Promise<HighlighterCore> | undefined;

const getHighlighter = async () => {
  highlighter ??= createHighlighterCore({
    themes: [
      import("shiki/themes/github-light-high-contrast.mjs"),
      import("shiki/themes/github-dark-high-contrast.mjs"),
    ],
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });

  return await highlighter;
};

const isListedLanguage = (name: string): name is keyof typeof languages =>
  Object.hasOwn(languages, name);

const getLanguage = (language: string) => {
  const name = language.toLowerCase();

  if (name === "ansi") {
    return name;
  }

  if (isListedLanguage(name)) {
    return name;
  }

  return aliases[name] ?? null;
};

// Loads a language and returns a highlighter for it, or null for a language
// that is not listed.
export const loadCodeParser = async (language: string) => {
  const lang = getLanguage(language);
  if (!lang || lang === "ansi") {
    return null;
  }
  const shiki = await getHighlighter();
  if (!shiki.getLoadedLanguages().includes(lang)) {
    await shiki.loadLanguage(languages[lang]);
  }
  const { createParser } = await import("prosemirror-highlight/shiki");
  const parser = createParser(shiki, {
    themes: {
      light: "github-light-high-contrast",
      dark: "github-dark-high-contrast",
    },
    defaultColor: false,
  });
  // The package adapter advances one character per line break. Preserve CR
  // (including mixed line endings) in the document, without wrong offsets.
  const parse: Parser = (options): ReturnType<Parser> =>
    options.content.includes("\r")
      ? []
      : parser({ ...options, language: lang });
  return parse;
};

export const loadHighlighter = async (language: string) => {
  const lang = getLanguage(language);

  if (!lang) {
    return null;
  }

  const shiki = await getHighlighter();

  if (lang !== "ansi" && !shiki.getLoadedLanguages().includes(lang)) {
    await shiki.loadLanguage(languages[lang]);
  }

  return {
    // Returns one React node per line, and the grammar state after the last
    // line. Pass that state back to continue where the code left off.
    highlight(code: string, state?: GrammarState) {
      const tokenize = (text: string) =>
        shiki.codeToTokens(text, {
          lang,
          themes: {
            light: "github-light-high-contrast",
            dark: "github-dark-high-contrast",
          },
          defaultColor: false,
          grammarState: state,
        }).tokens;

      // ANSI has no grammar state, so each line is tokenized on its own and
      // gets the same colors whether it arrives in one piece or streams.
      const tokens =
        lang === "ansi"
          ? code.split("\n").flatMap((line) => tokenize(line))
          : tokenize(code);

      return {
        lines: tokens.map((line) =>
          line.map((token, index) => (
            <span
              key={index}
              // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Shiki returns CSS declarations keyed by property name.
              style={token.htmlStyle as React.CSSProperties}
              className="text-(--shiki-light) dark:text-(--shiki-dark)"
            >
              {token.content}
            </span>
          ))
        ),
        state: shiki.getLastGrammarState(tokens),
      };
    },
  };
};

// Returns one React node per line, or null for a language that is not listed.
export const highlightCode = async (code: string, language: string) => {
  const loaded = await loadHighlighter(language);

  return loaded ? loaded.highlight(code).lines : null;
};
