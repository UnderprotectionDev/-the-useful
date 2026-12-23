import * as React from "react";
import { createCssVariablesTheme, createHighlighterCore } from "shiki/core";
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

// Tags read as keywords and an attribute's "=" as plain code, as in Paper.
const usefulPartsTheme = () => {
  const theme = createCssVariablesTheme({
    name: "useful-parts",
    variablePrefix: "--syntax-theme-",
    fontStyle: false,
  });
  return {
    ...theme,
    tokenColors: [
      ...(theme.tokenColors ?? []),
      {
        scope: "entity.name.tag",
        settings: { foreground: "var(--syntax-theme-token-keyword)" },
      },
      {
        scope: [
          // The name in "create index …" reads as an identifier.
          "entity.name.function.sql",
          "meta.tag keyword.operator.assignment",
          "meta.tag punctuation.separator.key-value",
        ],
        settings: { foreground: "var(--syntax-theme-foreground)" },
      },
    ],
  };
};

let highlighter: Promise<HighlighterCore> | undefined;

const getHighlighter = async () => {
  highlighter ??= createHighlighterCore({
    themes: [usefulPartsTheme()],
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

export const shikiThemes = {
  dark: "useful-parts",
} as const;

// Loads the shared Shiki instance with a language's grammar, or returns null
// for a language that is not listed.
export const loadGrammar = async (language: string) => {
  const lang = getLanguage(language);

  if (!lang) {
    return null;
  }

  const shiki = await getHighlighter();

  if (lang !== "ansi" && !shiki.getLoadedLanguages().includes(lang)) {
    await shiki.loadLanguage(languages[lang]);
  }

  return { shiki, lang };
};

// Loads a language and returns a highlighter for it, or null for a language
// that is not listed.
export const loadHighlighter = async (language: string) => {
  const loaded = await loadGrammar(language);

  if (!loaded) {
    return null;
  }

  const { shiki, lang } = loaded;

  return {
    // Returns one React node per line, and the grammar state after the last
    // line. Pass that state back to continue where the code left off.
    highlight(code: string, state?: GrammarState) {
      const tokenize = (text: string) =>
        shiki.codeToTokens(text, {
          lang,
          themes: shikiThemes,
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
              className="text-(--shiki-dark)"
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
