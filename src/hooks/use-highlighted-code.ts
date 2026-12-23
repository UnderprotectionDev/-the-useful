import * as React from "react";

import type { loadHighlighter } from "@/lib/highlighter";

const loadLanguage = async (language: string) => {
  const { loadHighlighter: load } = await import("@/lib/highlighter");
  return await load(language);
};

export const codeForHighlighting = (value: string, lineLimit?: number) => {
  // A trailing newline would render as an extra empty line.
  const code = value.endsWith("\n") ? value.slice(0, -1) : value;
  if (lineLimit === undefined) {
    return code;
  }
  if (lineLimit === 0) {
    return "";
  }
  let end = -1;
  for (let line = 0; line < lineLimit; line += 1) {
    end = code.indexOf("\n", end + 1);
    if (end === -1) {
      return code;
    }
  }
  return code.slice(0, end);
};

export const useHighlightedCode = (
  value: string,
  language: string,
  lineLimit?: number
) => {
  const code = codeForHighlighting(value, lineLimit);
  const [loaded, setLoaded] = React.useState<{
    language: string;
    highlighter: Awaited<ReturnType<typeof loadHighlighter>>;
  } | null>(null);
  const highlighter = loaded?.language === language ? loaded.highlighter : null;

  React.useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const next = await loadLanguage(language);
        if (!cancelled) {
          setLoaded({ language, highlighter: next });
        }
      } catch {
        // Highlighting is optional; the plain code stays visible.
      }
    };
    void load();

    return () => {
      cancelled = true;
    };
  }, [language]);

  // The complete lines, highlighted. While the code streams, only the new
  // lines are tokenized, starting from the grammar state of the last one.
  const [done, setDone] = React.useState<{
    highlighter: typeof highlighter;
    text: string;
    lines: React.ReactNode[];
    state?: Parameters<NonNullable<typeof highlighter>["highlight"]>[1];
  }>({ highlighter: null, text: "", lines: [] });

  let next = done;

  if (next.highlighter !== highlighter || !code.startsWith(next.text)) {
    next = { highlighter, text: "", lines: [] };
  }

  const end = code.lastIndexOf("\n") + 1;

  if (highlighter && end > next.text.length) {
    const result = highlighter.highlight(
      code.slice(next.text.length, end - 1),
      next.state
    );

    next = {
      highlighter,
      text: code.slice(0, end),
      lines: [...next.lines, ...result.lines],
      state: result.state,
    };
  }

  if (next !== done) {
    setDone(next);
  }

  // The last line is still being written, so it is tokenized on every render.
  const tail = code.slice(end);

  return React.useMemo(() => {
    if (!highlighter) {
      return code.split("\n");
    }

    return [...next.lines, highlighter.highlight(tail, next.state).lines[0]];
  }, [code, highlighter, next, tail]);
};
