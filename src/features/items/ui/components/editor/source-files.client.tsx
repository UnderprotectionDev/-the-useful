import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { bracketMatching, indentOnInput } from "@codemirror/language";
import { search, searchKeymap } from "@codemirror/search";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { decodeOriginalText, textEncodingOf } from "@/features/assets/public";
import type { AssetAttributes } from "@/features/items/content/schema";

const decodeFile = (bytes: Uint8Array) => {
  const { encoding, bom } = textEncodingOf(bytes);
  const text = decodeOriginalText(bytes.subarray(bom), encoding, true);
  // With an explicit separator CodeMirror won't normalize other newline
  // sequences. Mixed LF/CRLF retains literal CRs and existing lines.
  let separator: "\r\n" | "\r" | "\n" = "\n";
  if (text.includes("\r\n") && !/[\r\n]/u.test(text.replaceAll("\r\n", ""))) {
    separator = "\r\n";
  } else if (!text.includes("\n") && text.includes("\r")) {
    separator = "\r";
  }
  return { text, encoding, separator, bom: bytes.slice(0, bom) };
};

type DecodedFile = ReturnType<typeof decodeFile>;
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
  const notify = useEffectEvent((text: string) => {
    onChange(file.assetId, encodeFile(text, initial, file.filename));
  });
  useEffect((): (() => void) | undefined => {
    const state = EditorState.create({
      doc: initial.text,
      extensions: [
        EditorState.lineSeparator.of(initial.separator),
        lineNumbers(),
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
              maxHeight: "50vh",
              fontFamily: "var(--font-mono)",
              fontVariationSettings: '"MONO" 1',
            },
            ".cm-gutters": {
              backgroundColor: "var(--code)",
              color: "var(--code-line-number)",
              borderRight: "1px solid var(--border-raised)",
            },
            ".cm-content": { caretColor: "var(--code-foreground)" },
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
    const view =
      host.current && state.sliceDoc() === initial.text
        ? new EditorView({ state, parent: host.current })
        : null;
    return () => {
      view?.destroy();
    };
  }, [initial, file.filename]);
  const endings = { "\r\n": "CRLF", "\r": "CR", "\n": "LF / mixed" };
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {initial.encoding.toUpperCase()}{" "}
        {initial.bom.length > 0 ? "with BOM" : ""} ·{" "}
        {endings[initial.separator]}
      </p>
      <div
        ref={host}
        className="min-w-0 overflow-hidden rounded-md border bg-code focus-within:focus-ring"
      />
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
    queryFn: async () => {
      const response = await fetch(`/api/assets/${file.assetId}`);
      if (!response.ok) {
        throw new Error("Unable to load original file.");
      }
      return decodeFile(new Uint8Array(await response.arrayBuffer()));
    },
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
  onChange,
}: {
  files: AssetAttributes[];
  activeIds: ReadonlySet<string>;
  onChange: (id: string, file: File) => void;
}) => (
  <section aria-label="Source files" className="space-y-3">
    <h2 className="text-lg font-semibold">Source files</h2>
    <Tabs defaultValue={files[0]?.assetId}>
      <TabsList
        className="max-w-full justify-start overflow-x-auto p-1.5"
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
