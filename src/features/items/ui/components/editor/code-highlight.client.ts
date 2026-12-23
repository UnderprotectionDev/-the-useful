import { Extension } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { DecorationSet } from "@tiptap/pm/view";
import type { Decoration, EditorView } from "@tiptap/pm/view";

import type { loadCodeParser } from "@/features/items/content/code-parser";

class HighlightState {
  readonly blocks: Map<number, Node>;
  readonly decorations: DecorationSet;

  constructor(blocks: Map<number, Node>, decorations: DecorationSet) {
    this.blocks = blocks;
    this.decorations = decorations;
  }
}

const key = new PluginKey<HighlightState>("shikiHighlight");
const typingPause = 120;

const yieldToBrowser = async () => {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  setTimeout(resolve, 0, undefined);
  await promise;
};

const loadParser = async (language: string) => {
  try {
    const { loadCodeParser: load } =
      await import("@/features/items/content/code-parser");
    return await load(language);
  } catch {
    return null;
  }
};

export const CodeHighlight = Extension.create({
  name: "shikiHighlight",
  addProseMirrorPlugins() {
    const parsers = new Map<string, ReturnType<typeof loadCodeParser>>();

    const parserFor = async (language: string) => {
      const parser = parsers.get(language) ?? loadParser(language);
      parsers.set(language, parser);
      return await parser;
    };

    const refresh = async (view: EditorView, signal: AbortSignal) => {
      const state = key.getState(view.state);
      if (!state || view.isDestroyed || view.composing) {
        return;
      }
      const { doc } = view.state;
      const blocks = new Map<number, Node>();
      doc.descendants((node, pos) => {
        if (node.type.name === "codeBlock") {
          blocks.set(pos, node);
          return false;
        }
        return true;
      });

      if (blocks.size === 0 && state.decorations === DecorationSet.empty) {
        return;
      }

      const decorations: Decoration[][] = [];
      for (const [pos, node] of blocks) {
        const end = pos + node.nodeSize;
        if (state.blocks.get(pos) === node) {
          decorations.push(
            state.decorations
              // oxlint-disable-next-line unicorn/no-array-method-this-argument -- ProseMirror range lookup.
              .find(pos, end)
              .filter(({ from, to }) => from >= pos && to <= end)
          );
          continue;
        }
        const language: unknown = node.attrs.language;
        // oxlint-disable-next-line eslint/no-await-in-loop -- Load and highlight one block per task.
        const parse = await parserFor(
          typeof language === "string" ? language : ""
        );
        if (signal.aborted || view.state.doc !== doc || view.composing) {
          return;
        }
        if (parse) {
          decorations.push(
            parse({ content: node.textContent, pos, size: node.nodeSize })
          );
          // oxlint-disable-next-line eslint/no-await-in-loop -- Yield between tokenization and view updates.
          await yieldToBrowser();
        }
      }

      if (!signal.aborted && view.state.doc === doc && !view.composing) {
        view.dispatch(
          view.state.tr.setMeta(
            key,
            new HighlightState(
              blocks,
              DecorationSet.create(doc, decorations.flat())
            )
          )
        );
      }
    };

    return [
      new Plugin<HighlightState>({
        key,
        state: {
          init: () => new HighlightState(new Map(), DecorationSet.empty),
          apply(tr, state) {
            const refreshed: unknown = tr.getMeta(key);
            if (refreshed instanceof HighlightState) {
              return refreshed;
            }
            if (!tr.docChanged) {
              return state;
            }

            // Keep the displayed colours while a newer snapshot is pending.
            const blocks = new Map<number, Node>();
            for (const [pos, node] of state.blocks) {
              const mapped = tr.mapping.mapResult(pos);
              if (!mapped.deleted && tr.doc.nodeAt(mapped.pos) === node) {
                blocks.set(mapped.pos, node);
              }
            }
            return new HighlightState(
              blocks,
              // oxlint-disable-next-line unicorn/no-array-method-this-argument -- ProseMirror transaction mapping.
              state.decorations.map(tr.mapping, tr.doc)
            );
          },
        },
        props: {
          decorations: (state) => key.getState(state)?.decorations,
        },
        view(view) {
          const lifetime = new AbortController();
          let timer: ReturnType<typeof setTimeout> | undefined;
          const schedule = (delay: number) => {
            clearTimeout(timer);
            timer = setTimeout(() => {
              if (view.composing) {
                schedule(typingPause);
              } else {
                void refresh(view, lifetime.signal);
              }
            }, delay);
          };
          schedule(0);
          return {
            update(_, previous) {
              if (view.state.doc !== previous.doc || view.composing) {
                schedule(typingPause);
              }
            },
            destroy() {
              lifetime.abort();
              clearTimeout(timer);
            },
          };
        },
      }),
    ];
  },
});
