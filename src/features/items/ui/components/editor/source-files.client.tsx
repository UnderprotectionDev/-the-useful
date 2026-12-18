import {
  defaultKeymap,
  history,
  historyKeymap,
  redo,
  undo,
} from "@codemirror/commands";
import { bracketMatching, indentOnInput } from "@codemirror/language";
import { search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { useQuery } from "@tanstack/react-query";
import { File as FileIcon, Redo2, Undo2, WrapText } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AssetAttributes } from "@/features/items/content/schema";
import { readOriginalText } from "@/features/items/ui/components/content/original-text.client";

import {
  loadSourceLanguage,
  sourceHighlighting,
} from "./source-language.client";

type OriginalText = Awaited<ReturnType<typeof readOriginalText>>;

const editSource = (original: OriginalText) => {
  const { text } = original;
  // With an explicit separator CodeMirror won't normalize other newline
  // sequences. Mixed LF/CRLF retains literal CRs and existing lines.
  let separator: "\r\n" | "\r" | "\n" = "\n";
  if (text.includes("\r\n") && !/[\r\n]/u.test(text.replaceAll("\r\n", ""))) {
    separator = "\r\n";
  } else if (!text.includes("\n") && text.includes("\r")) {
    separator = "\r";
  }
  return { ...original, separator };
};

type DecodedFile = ReturnType<typeof editSource>;
const encodeFile = (text: string, original: DecodedFile, filename: string) => {
  let body: Uint8Array<ArrayBuffer>;
  if (original.encoding === "utf-8") {
    body = new TextEncoder().encode(text);
  } else {
    body = new Uint8Array(text.length * 2);
    const view = new DataView(body.buffer);
    for (let index = 0; index < text.length; index += 1) {
      view.setUint16(
        index * 2,
        // UTF-16 requires individual code units, including surrogate pairs.
        // oxlint-disable-next-line unicorn/prefer-code-point
        text.charCodeAt(index),
        original.encoding === "utf-16le"
      );
    }
  }
  return new File([original.bom, body], filename, { type: "text/plain" });
};

const SourceEditor = ({
  file,
  initial,
  onChange,
}: {
  file: AssetAttributes;
  initial: DecodedFile;
  onChange: (id: string, file: File) => void;
}) => {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const wrapping = useRef(new Compartment());
  const language = useRef(new Compartment());
  const [wrap, setWrap] = useState(false);
  const notify = useEffectEvent((text: string) => {
    onChange(file.assetId, encodeFile(text, initial, file.filename));
  });
  useEffect((): (() => void) | undefined => {
    const state = EditorState.create({
      doc: initial.text,
      extensions: [
        EditorState.lineSeparator.of(initial.separator),
        lineNumbers(),
        wrapping.current.of([]),
        language.current.of([]),
        sourceHighlighting,
        history(),
        search(),
        indentOnInput(),
        bracketMatching(),
        keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
        EditorView.contentAttributes.of({
          "aria-label": `Source file: ${file.filename}`,
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            notify(update.state.sliceDoc());
          }
        }),
        EditorView.theme(
          {
            "&": {
              minHeight: "16rem",
              fontSize: "var(--text-mono)",
              color: "var(--code-foreground)",
              backgroundColor: "var(--code)",
            },
            "&.cm-focused": { outline: "none" },
            ".cm-scroller": {
              overflow: "auto",
              maxHeight: "var(--source-max-height, 50vh)",
              fontFamily: "var(--font-mono)",
              fontVariationSettings: '"MONO" 1',
            },
            ".cm-gutters": {
              backgroundColor: "var(--code)",
              color: "var(--code-line-number)",
              borderRight: "1px solid var(--border-raised)",
            },
            ".cm-content": {
              caretColor: "var(--code-foreground)",
              padding: "16px 0",
              lineHeight: "21px",
            },
            ".cm-gutterElement": {
              lineHeight: "21px",
              padding: "0 12px 0 16px",
            },
            ".cm-panels": {
              backgroundColor: "var(--card)",
              color: "var(--foreground)",
            },
            ".cm-button, .cm-textfield": {
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--border-strong)",
              background: "var(--background)",
              fontSize: "var(--text-label)",
            },
            ".cm-button:hover, .cm-textfield:hover": {
              borderColor: "var(--ring)",
            },
            ".cm-button:focus-visible, .cm-textfield:focus-visible": {
              outline: "2px solid var(--focus-ring)",
              outlineOffset: "2px",
            },
          },
          { dark: true }
        ),
      ],
    });
    // Never enter an editor that would normalize the source on initial load.
    const created =
      host.current && state.sliceDoc() === initial.text
        ? new EditorView({ state, parent: host.current })
        : null;
    view.current = created;
    // Highlighting arrives with the file type's parser; the text is unchanged.
    let active = true;
    const highlight = async () => {
      const parser = await loadSourceLanguage(file.filename, file.mediaType);
      if (active && parser) {
        created?.dispatch({ effects: language.current.reconfigure(parser) });
      }
    };
    void highlight();
    return () => {
      active = false;
      created?.destroy();
      view.current = null;
    };
  }, [initial, file.filename, file.mediaType]);
  const endings = { "\r\n": "CRLF", "\r": "CR", "\n": "LF" };
  const kind = file.filename.includes(".")
    ? (file.filename.split(".").at(-1) ?? "").toUpperCase()
    : "Text";
  const lines = initial.text
    .replace(/(?<ending>\r\n|\r|\n)$/u, "")
    .split(initial.separator).length;
  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-divider bg-code focus-within:focus-ring">
      <div className="flex h-11 items-center gap-2 border-b border-divider pr-2 pl-4">
        <FileIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
        <span className="truncate text-label">
          {file.relativePath ?? file.filename}
        </span>
        <span className="min-w-0 flex-1 truncate text-caption text-subtle-foreground">
          {kind} · {lines} lines · {initial.encoding.toUpperCase()}
          {initial.bom.length > 0 ? " with BOM" : ""} ·{" "}
          {endings[initial.separator]}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Undo"
          className="text-muted-foreground"
          onClick={() => {
            if (view.current) {
              undo(view.current);
            }
          }}
        >
          <Undo2 aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Redo"
          className="text-muted-foreground"
          onClick={() => {
            if (view.current) {
              redo(view.current);
            }
          }}
        >
          <Redo2 aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-pressed={wrap}
          className="text-muted-foreground aria-pressed:bg-accent"
          onClick={() => {
            const next = !wrap;
            setWrap(next);
            view.current?.dispatch({
              effects: wrapping.current.reconfigure(
                next ? EditorView.lineWrapping : []
              ),
            });
          }}
        >
          <WrapText aria-hidden="true" />
          Wrap
        </Button>
      </div>
      <div ref={host} className="min-w-0" />
    </div>
  );
};

const SourcePanel = ({
  file,
  onChange,
}: {
  file: AssetAttributes;
  onChange: (id: string, file: File) => void;
}) => {
  const query = useQuery({
    queryKey: ["source-file", file.assetId],
    staleTime: Infinity,
    queryFn: async ({ signal }) =>
      editSource(await readOriginalText(file.assetId, signal)),
  });
  if (query.isPending) {
    return <p>Loading source file…</p>;
  }
  if (query.isError) {
    return (
      <div className="space-y-2">
        <p role="alert">Unable to load this file as text.</p>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void query.refetch();
          }}
        >
          Retry
        </Button>
      </div>
    );
  }
  return <SourceEditor file={file} initial={query.data} onChange={onChange} />;
};

const SourceFiles = ({
  files,
  activeIds,
  selectedId,
  onSelect,
  onChange,
}: {
  files: AssetAttributes[];
  activeIds: ReadonlySet<string>;
  // Controlled from the Item page's Stored files list.
  selectedId?: string;
  onSelect?: (id: string) => void;
  onChange: (id: string, file: File) => void;
}) => (
  <section aria-label="Source files" className="space-y-3">
    <h2
      className={selectedId === undefined ? "text-lg font-semibold" : "sr-only"}
    >
      Source files
    </h2>
    <Tabs
      defaultValue={files[0]?.assetId}
      value={selectedId}
      onValueChange={(value) => {
        if (typeof value === "string") {
          onSelect?.(value);
        }
      }}
    >
      <TabsList
        className={
          selectedId === undefined
            ? "max-w-full justify-start overflow-x-auto p-1.5"
            : "sr-only"
        }
        aria-label="Source files"
      >
        {files.map((file) => (
          <TabsTrigger
            key={file.assetId}
            value={file.assetId}
            disabled={!activeIds.has(file.assetId)}
          >
            {file.relativePath ?? file.filename}
          </TabsTrigger>
        ))}
      </TabsList>
      {files.map((file) => (
        <TabsContent value={file.assetId} key={file.assetId} keepMounted>
          {!activeIds.has(file.assetId) && (
            <output>
              This file is no longer in Content. Undo the removal to continue
              editing it.
            </output>
          )}
          <div hidden={!activeIds.has(file.assetId)}>
            <SourcePanel file={file} onChange={onChange} />
          </div>
        </TabsContent>
      ))}
    </Tabs>
  </section>
);

export default SourceFiles;
