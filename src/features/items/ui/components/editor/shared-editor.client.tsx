import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { FileHandler } from "@tiptap/extension-file-handler";
import { Placeholder } from "@tiptap/extensions";
import { NodeSelection } from "@tiptap/pm/state";
import { EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import { createHighlightPlugin } from "prosemirror-highlight";
import type { Parser } from "prosemirror-highlight";
import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Ref } from "react";
import { useDropzone } from "react-dropzone";

import { captureFileSizeLimit } from "@/features/assets/schemas";
import {
  classifyText,
  deriveTitle,
  draftFile,
} from "@/features/items/content/draft";
import {
  assetNode,
  ContentCodeBlock,
  contentExtensions,
  LinkBlock,
} from "@/features/items/content/extensions";
import { contentDocumentShape } from "@/features/items/content/schema";
import type { ContentDocument } from "@/features/items/content/schema";
import {
  assetNodeTypes,
  assetReferences,
} from "@/features/items/content/serialization";
import { captureContentLimit } from "@/features/items/schemas";
import type { DocumentCapture } from "@/features/items/schemas";

import { SlashMenu } from "./editor-actions";
import { EditorToolbar } from "./editor-toolbar.client";
import { AssetNodeView, CodeNodeView, LinkNodeView } from "./node-views";

export interface SharedEditorHandle {
  snapshot: () => unknown;
  focus: () => void;
  pasteFiles: (files: File[]) => void;
}

const Highlight = Extension.create({
  name: "shikiHighlight",
  addProseMirrorPlugins() {
    const parsers = new Map<string, Parser | null>();
    const pending = new Map<string, Promise<void>>();
    return [
      createHighlightPlugin({
        parser: (options): ReturnType<Parser> => {
          const language = options.language ?? "";
          if (parsers.has(language)) {
            return parsers.get(language)?.(options) ?? [];
          }
          const load = async () => {
            try {
              const { loadCodeParser } =
                await import("@/features/items/content/code-parser");
              parsers.set(language, await loadCodeParser(language));
            } catch {
              parsers.set(language, null);
            }
          };
          const task = pending.get(language) ?? load();
          pending.set(language, task);
          return task;
        },
      }),
    ];
  },
});

class DraftFiles {
  private readonly files: Map<string, File>;
  constructor(initial: DocumentCapture["files"]) {
    this.files = new Map(initial.map(({ assetId, file }) => [assetId, file]));
  }
  add(assetId: string, file: File) {
    this.files.set(assetId, file);
  }
  get(assetId: string) {
    return this.files.get(assetId);
  }
  referenced(ids: Set<string>) {
    return [...this.files]
      .filter(([id]) => ids.has(id))
      .map(([assetId, file]) => ({ assetId, file }));
  }
}

const SharedEditor = ({
  initial,
  disabled,
  autoFocus,
  onDerivedTitle,
  onChange,
  onReady,
  ref,
}: {
  initial: DocumentCapture;
  disabled: boolean;
  autoFocus?: boolean;
  onDerivedTitle?: (title: string) => void;
  onChange?: (document: ContentDocument | null) => void;
  onReady: () => void;
  ref: Ref<SharedEditorHandle>;
}) => {
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(100);
  // Keep File handles for history (undo/redo); only live nodes are submitted.
  // Node views own and revoke their own object URLs on removal/unmount.
  const files = useMemo(() => new DraftFiles(initial.files), [initial.files]);
  const insertFiles = (target: Editor, added: File[], pos?: number) => {
    if (!target.isEditable) {
      return;
    }
    const existing = contentDocumentShape.safeParse({
      version: 1,
      doc: target.getJSON(),
    });
    const count = existing.success ? assetReferences(existing.data).length : 0;
    if (
      added.some((file) => file.size > captureFileSizeLimit) ||
      count + added.length > captureContentLimit
    ) {
      setError(
        `Add at most ${captureContentLimit} files, each at most ${captureFileSizeLimit / 1024 / 1024} MiB.`
      );
      return;
    }
    setError("");
    const entries = added.map(draftFile);
    for (const { assetId, file } of entries) {
      files.add(assetId, file);
    }
    const nodes = entries.map(({ node }) => node);
    if (pos === undefined && target.state.selection instanceof NodeSelection) {
      target
        .chain()
        .focus()
        .insertContentAt(target.state.selection.to, nodes)
        .run();
    } else if (pos === undefined) {
      target.chain().focus().insertContent(nodes).run();
    } else {
      target.chain().focus().insertContentAt(pos, nodes).run();
    }
  };
  const editorRef = useRef<Editor | null>(null);
  const dropzone = useDropzone({
    noClick: true,
    noKeyboard: true,
    noPaste: true,
    noDrag: true,
    disabled,
    multiple: true,
    maxSize: captureFileSizeLimit,
    onDrop: (added, rejected) => {
      if (rejected.length > 0) {
        setError(
          rejected
            .flatMap(({ errors }) => errors.map(({ message }) => message))
            .join(" ")
        );
      } else if (editorRef.current) {
        insertFiles(editorRef.current, added);
      }
    },
  });
  const preferPlainPaste = useRef(false);
  const editor = useEditor({
    immediatelyRender: false,
    content: initial.document.doc,
    autofocus: autoFocus === true ? "start" : false,
    editable: !disabled,
    extensions: [
      ...contentExtensions.filter(
        ({ name }) =>
          !["codeBlock", "image", "file", "linkBlock"].includes(name)
      ),
      ContentCodeBlock.extend({
        addNodeView: () =>
          ReactNodeViewRenderer(CodeNodeView, { contentDOMElementTag: "code" }),
      }),
      LinkBlock.extend({
        addNodeView: () => ReactNodeViewRenderer(LinkNodeView),
      }),
      ...assetNodeTypes.map((name) =>
        assetNode(name).extend({
          addNodeView: () =>
            ReactNodeViewRenderer((props) => (
              <AssetNodeView
                props={props}
                file={files.get(String(props.node.attrs.assetId))}
              />
            )),
        })
      ),
      Placeholder.configure({
        placeholder: "Paste or write something useful… Type / for blocks.",
      }),
      FileHandler.configure({
        consumePasteEvent: true,
        onPaste: (target, added) => {
          insertFiles(target, added);
        },
        onDrop: insertFiles,
      }),
      SlashMenu.configure({ chooseFile: dropzone.open }),
      Highlight,
    ],
    enablePasteRules: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": "Content",
        "aria-multiline": "true",
        class:
          "content-editor min-h-80 space-y-4 rounded-b-md px-6 py-6 text-base leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ring-inset",
      },
      transformPasted: (slice, _view, plain) => {
        preferPlainPaste.current = plain;
        return slice;
      },
      handlePaste: (view, event) => {
        const data = event.clipboardData;
        const plain = preferPlainPaste.current;
        preferPlainPaste.current = false;
        if (!data || data.files.length) {
          return false;
        }
        const text = data.getData("text/plain");
        if (!text) {
          return false;
        }
        if (view.state.selection.$from.parent.type.name === "codeBlock") {
          view.dispatch(view.state.tr.insertText(text));
          return true;
        }
        if (!plain && data.getData("text/html")) {
          return false;
        }
        const node = plain ? { type: "paragraph" } : classifyText(text);
        if (
          view.state.doc.textContent === "" &&
          view.state.doc.childCount === 1 &&
          node.type !== "paragraph"
        ) {
          view.dispatch(
            view.state.tr.replaceWith(
              0,
              view.state.doc.content.size,
              view.state.schema.nodeFromJSON(node)
            )
          );
        } else if (
          node.type === "linkBlock" &&
          view.state.selection.$from.parent.type.name === "paragraph" &&
          view.state.selection.$from.parent.content.size === 0
        ) {
          view.dispatch(
            view.state.tr.replaceSelectionWith(
              view.state.schema.nodeFromJSON(node)
            )
          );
        } else {
          view.dispatch(view.state.tr.insertText(text));
        }
        return true;
      },
    },
    onCreate: onReady,
    onUpdate: ({ editor: target }) => {
      const result = contentDocumentShape.safeParse({
        version: 1,
        doc: target.getJSON(),
      });
      onChange?.(result.success ? result.data : null);
      if (result.success) {
        onDerivedTitle?.(
          result.data.doc.content
            .map(deriveTitle)
            .find((title) => title !== "") ?? ""
        );
      }
    },
  });
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);
  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);
  useImperativeHandle(ref, () => ({
    snapshot: () => {
      if (!editor) {
        return null;
      }
      // Read live ProseMirror nodes: the draft may not be valid Content yet,
      // and submission validation reports document errors separately.
      const active = new Set<string>();
      editor.state.doc.descendants((node) => {
        if (assetNodeTypes.some((type) => type === node.type.name)) {
          active.add(String(node.attrs.assetId));
        }
      });
      return {
        document: { version: 1, doc: editor.getJSON() },
        files: files.referenced(active),
      };
    },
    focus: () => {
      editor?.commands.focus();
    },
    pasteFiles: (added) => {
      if (editor) {
        insertFiles(editor, added);
      }
    },
  }));

  return (
    <fieldset
      disabled={disabled}
      aria-label="Content editor"
      className="min-w-0 rounded-md border bg-background"
      {...dropzone.getRootProps({ role: "group" })}
    >
      <input {...dropzone.getInputProps({ "aria-label": "Choose a file" })} />
      {editor && (
        <EditorToolbar
          editor={editor}
          disabled={disabled}
          chooseFile={dropzone.open}
          zoom={zoom}
          onZoom={setZoom}
        />
      )}
      <p className="px-3 py-1.5 text-xs text-muted-foreground">
        Some browsers paste only one file. Choose or drop multiple files
        instead.
      </p>
      <div
        className="relative"
        style={{ zoom: zoom === 100 ? undefined : zoom / 100 }}
      >
        <EditorContent editor={editor} />
      </div>
      {error && (
        <p role="alert" className="p-2 text-foreground">
          {error}
        </p>
      )}
    </fieldset>
  );
};

export default SharedEditor;
