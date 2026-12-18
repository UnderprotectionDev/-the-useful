import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import type { Language } from "@codemirror/language";
import { tags } from "@lezer/highlight";

// Highlighting only: the language parsers, without their input handlers
// (auto-closed tags, list continuation), so typing stays byte-for-byte.
const loaders: Record<string, () => Promise<Language>> = {
  javascript: async () => {
    const { javascriptLanguage } = await import("@codemirror/lang-javascript");
    return javascriptLanguage;
  },
  jsx: async () => {
    const { jsxLanguage } = await import("@codemirror/lang-javascript");
    return jsxLanguage;
  },
  typescript: async () => {
    const { typescriptLanguage } = await import("@codemirror/lang-javascript");
    return typescriptLanguage;
  },
  tsx: async () => {
    const { tsxLanguage } = await import("@codemirror/lang-javascript");
    return tsxLanguage;
  },
  css: async () => {
    const { cssLanguage } = await import("@codemirror/lang-css");
    return cssLanguage;
  },
  html: async () => {
    const { htmlLanguage } = await import("@codemirror/lang-html");
    return htmlLanguage;
  },
  json: async () => {
    const { jsonLanguage } = await import("@codemirror/lang-json");
    return jsonLanguage;
  },
  markdown: async () => {
    const { markdownLanguage } = await import("@codemirror/lang-markdown");
    return markdownLanguage;
  },
  xml: async () => {
    const { xmlLanguage } = await import("@codemirror/lang-xml");
    return xmlLanguage;
  },
};

const byExtension: Record<string, string> = {
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "jsx",
  ts: "typescript",
  mts: "typescript",
  cts: "typescript",
  tsx: "tsx",
  css: "css",
  html: "html",
  htm: "html",
  json: "json",
  md: "markdown",
  markdown: "markdown",
  xml: "xml",
  svg: "xml",
  xsd: "xml",
  xsl: "xml",
  xslt: "xml",
  plist: "xml",
};

const languageName = (filename: string, mediaType: string) => {
  const extension = filename.includes(".")
    ? filename.split(".").at(-1)?.toLowerCase()
    : undefined;
  const known = extension === undefined ? undefined : byExtension[extension];
  if (known !== undefined) {
    return known;
  }
  if (mediaType === "application/json" || mediaType.endsWith("+json")) {
    return "json";
  }
  return /(?:^|\/|\+)xml$/u.test(mediaType) ? "xml" : undefined;
};

// Loads the parser for a stored file's type on demand; plain text has none.
export const loadSourceLanguage = async (
  filename: string,
  mediaType: string
) => {
  const name = languageName(filename, mediaType);
  return name === undefined ? null : await loaders[name]?.();
};

// The app's code tokens (Paper DS), as used by the Shiki theme.
export const sourceHighlighting = syntaxHighlighting(
  HighlightStyle.define([
    {
      tag: [
        tags.keyword,
        tags.controlKeyword,
        tags.definitionKeyword,
        tags.moduleKeyword,
        tags.operatorKeyword,
        tags.modifier,
        tags.self,
        tags.tagName,
        tags.heading,
      ],
      color: "var(--syntax-keyword)",
    },
    {
      tag: [
        tags.string,
        tags.special(tags.string),
        tags.regexp,
        tags.attributeValue,
      ],
      color: "var(--syntax-string)",
    },
    {
      tag: [tags.comment, tags.lineComment, tags.blockComment, tags.docComment],
      color: "var(--syntax-comment)",
    },
    {
      tag: [tags.number, tags.bool, tags.null, tags.atom, tags.unit],
      color: "var(--syntax-literal)",
    },
    {
      tag: [
        tags.function(tags.variableName),
        tags.function(tags.propertyName),
        tags.function(tags.definition(tags.variableName)),
        tags.className,
      ],
      color: "var(--syntax-function)",
    },
    { tag: tags.link, color: "var(--link)" },
    { tag: tags.strong, fontWeight: "700" },
    { tag: tags.emphasis, fontStyle: "italic" },
  ])
);
