import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { FileHandler } from "@tiptap/extension-file-handler";
import { Placeholder } from "@tiptap/extensions";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection } from "@tiptap/pm/state";
import { Decoration } from "@tiptap/pm/view";
import {
  EditorContent,
  ReactNodeViewRenderer,
  useEditor,
  useEditorState,
} from "@tiptap/react";
import { FilePlusIcon } from "lucide-react";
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

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { assetReferences } from "@/features/items/content/serialization";
import {
  captureContentLimit,
  captureFileSizeLimit,
} from "@/features/items/schemas";
import type { DocumentCapture } from "@/features/items/schemas";

import { blockActions, moveBlock, SlashMenu } from "./editor-actions";
import { AssetNodeView, CodeNodeView, LinkNodeView } from "./node-views";

export interface SharedEditorHandle {
  snapshot: () => DocumentCapture;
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
              const { loadCodeParser } = await import("@/lib/highlighter");
              const tokens = await loadCodeParser(language);
              parsers.set(
                language,
                tokens
                  ? ({ content, pos }) => {
                      if (content.includes("\r")) {
                        return [];
                      }
                      let from = pos + 1;
                      return tokens(content).flatMap((line) => {
                        const decorations = line.map((token) => {
                          const to = from + token.content.length;
                          const style =
                            typeof token.htmlStyle === "string"
                              ? token.htmlStyle
                              : Object.entries(token.htmlStyle ?? {})
                                  .map(([key, value]) => `${key}:${value}`)
                                  .join(";");
                          const decoration = Decoration.inline(from, to, {
                            style,
                            class: "shiki",
                          });
                          from = to;
                          return decoration;
                        });
                        from += 1;
                        return decorations;
                      });
                    }
                  : null
              );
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

const Toolbar = ({
  editor,
  chooseFile,
  disabled,
}: {
  editor: Editor;
  chooseFile: () => void;
  disabled: boolean;
}) => {
  const state = useEditorState({
    editor,
    selector: ({ editor: active }) => ({
      bold: active.isActive("bold"),
      italic: active.isActive("italic"),
      strike: active.isActive("strike"),
      code: active.isActive("code"),
      undo: active.can().undo(),
      redo: active.can().redo(),
    }),
  });
  const [linkUrl, setLinkUrl] = useState("");
  const marks = [
    {
      label: "Bold",
      active: state.bold,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "Italic",
      active: state.italic,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "Strike",
      active: state.strike,
      run: () => editor.chain().focus().toggleStrike().run(),
    },
    {
      label: "Inline code",
      active: state.code,
      run: () => editor.chain().focus().toggleCode().run(),
    },
  ];
  return (
    <fieldset
      aria-label="Content toolbar"
      className="flex flex-wrap gap-1 border-b p-2"
    >
      {marks.map(({ label, active, run }) => (
        <Button
          key={label}
          size="sm"
          type="button"
          variant={active ? "secondary" : "ghost"}
          aria-pressed={active}
          disabled={disabled}
          onClick={() => {
            run();
          }}
        >
          {label}
        </Button>
      ))}
      {blockActions.map(({ label, run }) => (
        <Button
          key={label}
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={() => {
            run(editor);
          }}
        >
          {label}
        </Button>
      ))}
      <Input
        aria-label="Inline link URL"
        className="w-36"
        placeholder="https://…"
        value={linkUrl}
        disabled={disabled}
        onChange={(event) => {
          setLinkUrl(event.target.value);
        }}
      />
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => {
          if (/^https?:\/\//u.test(linkUrl)) {
            editor.chain().focus().setLink({ href: linkUrl }).run();
          } else if (linkUrl === "") {
            editor.chain().focus().unsetLink().run();
          }
        }}
      >
        Inline link
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => {
          const { $from, to } = editor.state.selection;
          const position = $from.depth > 0 ? $from.after(1) : to;
          editor
            .chain()
            .focus()
            .insertContentAt(position, { type: "paragraph" })
            .setTextSelection(position + 1)
            .run();
        }}
      >
        Add paragraph
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={chooseFile}
      >
        <FilePlusIcon aria-hidden="true" />
        Choose file
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => {
          moveBlock(editor, -1);
        }}
      >
        Move block up
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => {
          moveBlock(editor, 1);
        }}
      >
        Move block down
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => {
          const { $from, from, to } = editor.state.selection;
          const start = $from.depth > 0 ? $from.before(1) : from;
          const end = $from.depth > 0 ? $from.after(1) : to;
          editor.view.dispatch(
            closeHistory(editor.state.tr.delete(start, end))
          );
          editor.commands.focus();
        }}
      >
        Remove block
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled || !state.undo}
        onClick={() => {
          editor.chain().focus().undo().run();
        }}
      >
        Undo
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled || !state.redo}
        onClick={() => {
          editor.chain().focus().redo().run();
        }}
      >
        Redo
      </Button>
    </fieldset>
  );
};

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
  onReady,
  ref,
}: {
  initial: DocumentCapture;
  disabled: boolean;
  autoFocus?: boolean;
  onDerivedTitle: (title: string) => void;
  onReady: () => void;
  ref: Ref<SharedEditorHandle>;
}) => {
  const [error, setError] = useState("");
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
      setError("Add at most 20 files, each at most 25 MiB.");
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
      ...(["image", "file"] as const).map((name) =>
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
          "content-editor min-h-52 space-y-3 p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring",
      },
      handlePaste: (view, event) => {
        const data = event.clipboardData;
        if (!data || data.files.length || data.getData("text/html")) {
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
        const node = classifyText(text);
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
      if (result.success) {
        onDerivedTitle(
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
    editor?.setEditable(!disabled);
  }, [editor, disabled]);
  useImperativeHandle(ref, () => ({
    snapshot: () => {
      const document = contentDocumentShape.parse({
        version: 1,
        doc: editor?.getJSON(),
      });
      const active = new Set(
        assetReferences(document).map(({ assetId }) => assetId)
      );
      return { document, files: files.referenced(active) };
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
      className="min-w-0 rounded-lg border"
      {...dropzone.getRootProps({ role: "group" })}
    >
      <input {...dropzone.getInputProps({ "aria-label": "Choose a file" })} />
      {editor && (
        <Toolbar
          editor={editor}
          disabled={disabled}
          chooseFile={dropzone.open}
        />
      )}
      <div className="relative">
        <EditorContent editor={editor} />
      </div>
      {error && (
        <p role="alert" className="p-2 text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
};

export default SharedEditor;
