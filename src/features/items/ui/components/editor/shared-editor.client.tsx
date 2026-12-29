import type { Editor } from "@tiptap/core";
import { FileHandler } from "@tiptap/extension-file-handler";
import { Placeholder } from "@tiptap/extensions";
import type { Node } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import { EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { CircleAlertIcon } from "lucide-react";
import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { DragEvent, MouseEvent, ReactNode, Ref } from "react";
import { useDropzone } from "react-dropzone";

import {
  captureFileCountLimit,
  captureFileSizeLimit,
} from "@/features/assets/schemas";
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
import type { DocumentCapture, ItemDetail } from "@/features/items/schemas";

import { parseBlock, withoutForeignFiles } from "./block-clipboard.client";
import { BlockDrop, placeDragged } from "./block-drop.client";
import { CodeHighlight } from "./code-highlight.client";
import { leaveSelectedBlock, SlashMenu } from "./editor-actions";
import { EditorToolbar } from "./editor-toolbar.client";
import {
  AssetNodeView,
  CodeNodeView,
  EditableContext,
  LinkNodeView,
  LinkProblemContext,
  LinkStatusContext,
} from "./node-views";
import type { RemovedBlock } from "./removal-notice.client";
import { insertBlocks, useRemovalNotice } from "./removal-notice.client";
import { MakeVariable, TemplateDecorations } from "./template-editor.client";
import { inheritedLinkIndexes, linkBlocks } from "./template-links.client";

export interface SharedEditorHandle {
  snapshot: () => unknown;
  snapshotInheritedLinks: () => number[] | undefined;
  focus: () => void;
  pasteFiles: (files: File[]) => void;
  // Capture's grow line: add an empty block at the end, or choose files.
  append: (type: "paragraph" | "codeBlock") => void;
  chooseFiles: () => void;
  // Derive's "Quote in new Item": a quote of the source, then its title.
  quote: (text: string, attribution: { title: string; href: string }) => void;
  // Puts back blocks that an earlier editor of this Item removed.
  restore: (blocks: RemovedBlock[]) => void;
}

// Capture lays the editor out as its document zone; Detail keeps the panel.
export interface CaptureLayout {
  toolbar: boolean;
  before?: ReactNode;
  after?: ReactNode;
  bodyClassName: string;
  placeholder: string;
  // Dock the toolbar inside the body after `before`, sticky while scrolling
  // (Item page edit mode); otherwise it sits above the body. The Content then
  // ends in blank space that starts a new line when pressed.
  toolbarInBody?: boolean;
  // Quick drafts and Derive Item (Paper 04.1 and 06.3) show no paste note.
  pasteNote?: boolean;
  // Set once a save has found an invalid Link block.
  linkProblem?: string;
  linkStatus?: "fetching" | "fetched";
  template?: {
    enabled: boolean;
  };
}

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

const activeDraftFiles = (doc: Node, files: DraftFiles) => {
  const active = new Set<string>();
  doc.descendants((node) => {
    if (assetNodeTypes.some((type) => type === node.type.name)) {
      active.add(String(node.attrs.assetId));
    }
  });
  return files.referenced(active);
};

const assetBlockCount = (editor: Editor) => {
  const result = contentDocumentShape.safeParse({
    version: 1,
    doc: editor.getJSON(),
  });
  return result.success ? assetReferences(result.data).length : 0;
};

const templateDecorations = (layout: CaptureLayout | undefined) =>
  layout?.template ? [TemplateDecorations] : [];

const templateAction = (layout: CaptureLayout | undefined, editor: Editor) =>
  layout?.template?.enabled === true ? <MakeVariable editor={editor} /> : null;

const editorTemplateAttribute = (layout: CaptureLayout) =>
  layout.template?.enabled === true ? "" : undefined;

const LinkStateContext = ({
  layout,
  children,
}: {
  layout: CaptureLayout;
  children: ReactNode;
}) => (
  <LinkProblemContext value={layout.linkProblem ?? null}>
    <LinkStatusContext value={layout.linkStatus ?? null}>
      {children}
    </LinkStatusContext>
  </LinkProblemContext>
);

const appendBlock = (editor: Editor, type: "paragraph" | "codeBlock") => {
  const last = editor.state.doc.lastChild;
  // Reuse a trailing empty paragraph instead of stacking blank lines.
  if (
    type === "paragraph" &&
    last?.type.name === "paragraph" &&
    last.content.size === 0
  ) {
    editor.chain().focus("end").run();
    return;
  }
  const end = editor.state.doc.content.size;
  editor
    .chain()
    .insertContentAt(end, { type })
    .focus(end + 1)
    .run();
};

// A press in the blank space below the Content starts a new line there. The
// line is not added on open: that would autosave an Item nobody edited.
const continueBelow = (editor: Editor, event: MouseEvent<HTMLDivElement>) => {
  const { target, currentTarget: body, clientX, clientY } = event;
  const onScrollbar =
    clientX >= body.getBoundingClientRect().left + body.clientWidth;
  if (
    event.button !== 0 ||
    onScrollbar ||
    !editor.isEditable ||
    // Menus opened over the blank space, such as "/", keep their own presses.
    !(
      target === body ||
      (target instanceof Element && target.matches("[data-writing-space]"))
    ) ||
    clientY <= editor.view.dom.getBoundingClientRect().bottom
  ) {
    return;
  }
  // Keep the browser from moving focus away again.
  event.preventDefault();
  appendBlock(editor, "paragraph");
};

const belowContent = (editor: Editor, event: DragEvent<HTMLDivElement>) =>
  editor.isEditable &&
  event.clientY > editor.view.dom.getBoundingClientRect().bottom &&
  (editor.view.dragging !== null || event.dataTransfer.types.includes("Files"));

// ProseMirror takes drops on the Content itself; the space below it is where
// most people aim for the end.
const dropBelow = (
  editor: Editor,
  event: DragEvent<HTMLDivElement>,
  insertFiles: (target: Editor, files: File[], pos: number) => void
) => {
  if (!belowContent(editor, event)) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const { dragging } = editor.view;
  if (dragging === null) {
    insertFiles(
      editor,
      [...event.dataTransfer.files],
      editor.state.doc.content.size
    );
    return;
  }
  placeDragged(editor.view, dragging.slice, {
    at: editor.state.doc.content.size,
    move: dragging.move,
  });
};

const SharedEditor = ({
  initial,
  templateSource,
  disabled,
  autoFocus,
  onDerivedTitle,
  onChange,
  onReady,
  restoreSaved,
  layout,
  ref,
}: {
  layout?: CaptureLayout;
  initial: DocumentCapture;
  templateSource?: Pick<ItemDetail, "imageSizes">;
  disabled: boolean;
  autoFocus?: boolean;
  onDerivedTitle?: (title: string) => void;
  onChange?: (document: ContentDocument | null) => void;
  onReady: (editor: Editor) => void;
  // Set when edits are autosaved: puts removed blocks back in the saved Item
  // once this editor has closed.
  restoreSaved?: (blocks: RemovedBlock[]) => void;
  ref: Ref<SharedEditorHandle>;
}) => {
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(100);
  // Keep File handles for history (undo/redo); only live nodes are submitted.
  // Node views own and revoke their own object URLs on removal/unmount.
  const files = useMemo(() => new DraftFiles(initial.files), [initial.files]);
  const initialAssets = useMemo(
    () =>
      new Set(assetReferences(initial.document).map(({ assetId }) => assetId)),
    [initial.document]
  );
  const insertFiles = (target: Editor, added: File[], pos?: number) => {
    if (!target.isEditable) {
      return;
    }
    const count =
      templateSource === undefined
        ? assetBlockCount(target)
        : activeDraftFiles(target.state.doc, files).length;
    const limit =
      templateSource === undefined
        ? captureContentLimit
        : captureFileCountLimit;
    if (
      added.some((file) => file.size > captureFileSizeLimit) ||
      count + added.length > limit
    ) {
      setError(
        `Add at most ${limit} files, each at most ${captureFileSizeLimit / 1024 / 1024} MiB.`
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
  // Files chosen from the grow line land at the end of the document.
  const appendChosen = useRef(false);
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
        insertFiles(
          editorRef.current,
          added,
          appendChosen.current
            ? editorRef.current.state.doc.content.size
            : undefined
        );
      }
      appendChosen.current = false;
    },
  });
  const preferPlainPaste = useRef(false);
  const { noticeRemoval, notice } = useRemovalNotice({
    fileFor: (assetId) => files.get(assetId),
    restoreSaved,
  });
  const originalLinks = useRef<ReadonlySet<Node> | null>(null);
  const editor = useEditor({
    immediatelyRender: false,
    content: initial.document.doc,
    autofocus: autoFocus === true ? "start" : false,
    editable: !disabled,
    extensions: [
      ...templateDecorations(layout),
      ...contentExtensions
        .filter(
          ({ name }) =>
            !["codeBlock", "image", "file", "linkBlock"].includes(name)
        )
        // BlockDrop draws the line instead.
        .map((extension) =>
          extension.name === StarterKit.name
            ? extension.configure({ dropcursor: false })
            : extension
        ),
      ContentCodeBlock.extend({
        addNodeView: () =>
          ReactNodeViewRenderer(CodeNodeView, { contentDOMElementTag: "code" }),
      }),
      LinkBlock.extend({
        draggable: true,
        parseHTML: parseBlock("linkBlock"),
        addNodeView: () => ReactNodeViewRenderer(LinkNodeView),
      }),
      ...assetNodeTypes.map((name) =>
        assetNode(name).extend({
          draggable: true,
          parseHTML: parseBlock(name),
          addNodeView: () =>
            ReactNodeViewRenderer((props) => {
              const id = String(props.node.attrs.assetId);
              return (
                <AssetNodeView
                  props={props}
                  file={files.get(id)}
                  inherited={
                    templateSource !== undefined && initialAssets.has(id)
                  }
                  inheritedImageSize={templateSource?.imageSizes?.[id]}
                />
              );
            }),
        })
      ),
      Placeholder.configure({
        placeholder:
          layout?.placeholder ??
          "Paste or write something useful… Type / for blocks.",
      }),
      FileHandler.configure({
        consumePasteEvent: true,
        onPaste: (target, added) => {
          insertFiles(target, added);
        },
      }),
      BlockDrop.configure({ onFiles: insertFiles }),
      SlashMenu.configure({ chooseFile: dropzone.open }),
      CodeHighlight,
    ],
    enablePasteRules: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": "Content",
        "aria-multiline": "true",
        class: layout
          ? "content-editor capture-editor space-y-4 text-base leading-6 outline-none"
          : "content-editor min-h-80 space-y-4 rounded-b-md px-6 py-6 text-base leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ring-inset",
      },
      // A quick second press on an image or file keeps it selected.
      handleDoubleClickOn: (view, _pos, node, nodePos, _event, direct) => {
        if (!direct || !node.isBlock || !node.isAtom) {
          return false;
        }
        view.dispatch(
          view.state.tr.setSelection(
            NodeSelection.create(view.state.doc, nodePos)
          )
        );
        return true;
      },
      handleTextInput: (view, _from, _to, text) => {
        if (!leaveSelectedBlock(view)) {
          return false;
        }
        view.dispatch(view.state.tr.insertText(text));
        return true;
      },
      handleDOMEvents: {
        // Phone keyboards and input methods compose without a key press.
        beforeinput: (view, event) => {
          if (
            event.inputType !== "insertText" ||
            event.data === null ||
            !leaveSelectedBlock(view)
          ) {
            return false;
          }
          event.preventDefault();
          view.dispatch(view.state.tr.insertText(event.data));
          return true;
        },
        compositionstart: (view) => {
          leaveSelectedBlock(view);
          return false;
        },
      },
      transformPasted: (slice, _view, plain) => {
        preferPlainPaste.current = plain;
        const pasted = withoutForeignFiles(
          slice,
          (assetId) =>
            initialAssets.has(assetId) || files.get(assetId) !== undefined
        );
        setError(
          pasted.dropped
            ? "Images and files stay with their own Item. Add the original here instead."
            : ""
        );
        return pasted.slice;
      },
      handlePaste: (view, event, slice) => {
        const data = event.clipboardData;
        const plain = preferPlainPaste.current;
        preferPlainPaste.current = false;
        leaveSelectedBlock(view);
        if (!data || data.files.length) {
          return false;
        }
        // Nothing here can be pasted; keep what is selected.
        if (slice.size === 0 && data.getData("text/html")) {
          return true;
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
    onMount: ({ editor: active }) => {
      if (templateSource !== undefined) {
        originalLinks.current = new Set(linkBlocks(active.state.doc));
      }
    },
    onCreate: ({ editor: active }) => {
      onReady(active);
    },
    onTransaction: noticeRemoval,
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
      return {
        document: { version: 1, doc: editor.getJSON() },
        files: activeDraftFiles(editor.state.doc, files),
      };
    },
    snapshotInheritedLinks: () =>
      editor && originalLinks.current
        ? inheritedLinkIndexes(editor.state.doc, originalLinks.current)
        : undefined,
    focus: () => {
      editor?.commands.focus();
    },
    pasteFiles: (added) => {
      if (editor) {
        insertFiles(editor, added);
      }
    },
    append: (type) => {
      if (editor?.isEditable !== true) {
        return;
      }
      appendBlock(editor, type);
    },
    chooseFiles: () => {
      appendChosen.current = true;
      dropzone.open();
    },
    quote: (text, attribution) => {
      if (editor?.isEditable !== true) {
        return;
      }
      // An empty draft's lone paragraph gives way to the quote.
      const end = editor.state.doc.content.size;
      const at = editor.isEmpty ? { from: 0, to: end } : end;
      editor
        .chain()
        .insertContentAt(at, [
          {
            type: "blockquote",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: `“${text}”` }],
              },
              {
                type: "paragraph",
                content: [
                  { type: "text", text: "— " },
                  {
                    type: "text",
                    text: attribution.title,
                    marks: [
                      { type: "link", attrs: { href: attribution.href } },
                    ],
                  },
                ],
              },
            ],
          },
          { type: "paragraph" },
        ])
        .focus("end")
        .run();
    },
    restore: (blocks) => {
      if (!editor) {
        return;
      }
      for (const { assetId, file } of blocks) {
        if (file) {
          files.add(assetId, file);
        }
      }
      insertBlocks(
        editor,
        blocks.map(({ json, index }) => ({
          node: editor.schema.nodeFromJSON(json),
          index,
        }))
      );
    },
  }));
  const toolbar = editor && (layout === undefined || layout.toolbar) && (
    <EditorToolbar
      editor={editor}
      templateAction={templateAction(layout, editor)}
      disabled={disabled}
      chooseFile={() => {
        appendChosen.current = false;
        dropzone.open();
      }}
      zoom={zoom}
      onZoom={setZoom}
    />
  );
  const errorMessage = error && (
    <p
      role="alert"
      className="mt-4 flex items-center gap-2 rounded-md border border-border bg-popover px-3 py-2 text-sm text-foreground"
    >
      <CircleAlertIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-destructive"
      />
      {error}
    </p>
  );

  const pasteNote =
    "Some browsers paste only one file. Choose or drop multiple files instead.";

  if (layout) {
    return (
      <fieldset
        disabled={disabled}
        aria-label="Content editor"
        className="flex min-h-0 min-w-0 flex-1 flex-col"
        {...dropzone.getRootProps({ role: "group" })}
      >
        <input {...dropzone.getInputProps({ "aria-label": "Choose a file" })} />
        {toolbar !== null &&
          toolbar !== false &&
          layout.toolbarInBody !== true && (
            <div className="shrink-0 border-b border-divider px-6 py-1 sm:px-12">
              {toolbar}
            </div>
          )}
        <div
          role="presentation"
          className={layout.bodyClassName}
          onMouseDown={(event) => {
            if (editor && layout.toolbarInBody === true) {
              continueBelow(editor, event);
            }
          }}
          onDragOver={(event) => {
            if (editor && belowContent(editor, event)) {
              event.preventDefault();
            }
          }}
          onDrop={(event) => {
            if (editor) {
              dropBelow(editor, event, insertFiles);
            }
          }}
        >
          {layout.before}
          {toolbar !== null &&
            toolbar !== false &&
            layout.toolbarInBody === true && (
              <div
                data-template-toolbar={editorTemplateAttribute(layout)}
                className="sticky top-0 z-10 -mt-2 rounded-md border border-divider bg-background px-2 py-1 data-[template-toolbar]:mt-6 data-[template-toolbar]:rounded-none data-[template-toolbar]:border-x-0 data-[template-toolbar]:px-0 data-[template-toolbar]:py-0"
              >
                {toolbar}
              </div>
            )}
          <div
            data-writing-space={layout.toolbarInBody === true ? "" : undefined}
            className="relative data-[template-editor]:mt-5 data-[writing-space]:shrink-0 data-[writing-space]:grow data-[writing-space]:cursor-text data-[writing-space]:pb-40 data-[template-editor]:[&_[data-editor-variable]]:rounded-sm data-[template-editor]:[&_[data-editor-variable]]:bg-primary/10 data-[template-editor]:[&_[data-editor-variable]]:text-link"
            data-template-editor={editorTemplateAttribute(layout)}
            style={{ zoom: zoom === 100 ? undefined : zoom / 100 }}
          >
            <EditableContext value={!disabled}>
              <LinkStateContext layout={layout}>
                <EditorContent editor={editor} />
              </LinkStateContext>
            </EditableContext>
          </div>
          {/* In view however long the Content is. */}
          <div className="sticky bottom-0 z-10">
            {errorMessage}
            {notice}
          </div>
          {layout.after}
          {layout.pasteNote !== false && (
            <p className="text-xs text-subtle-foreground">{pasteNote}</p>
          )}
        </div>
      </fieldset>
    );
  }

  return (
    <fieldset
      disabled={disabled}
      aria-label="Content editor"
      className="min-w-0 rounded-md border bg-background"
      {...dropzone.getRootProps({ role: "group" })}
    >
      <input {...dropzone.getInputProps({ "aria-label": "Choose a file" })} />
      {toolbar}
      <p className="px-3 py-1.5 text-xs text-muted-foreground">{pasteNote}</p>
      <div
        className="relative"
        style={{ zoom: zoom === 100 ? undefined : zoom / 100 }}
      >
        <EditorContent editor={editor} />
      </div>
      {errorMessage}
    </fieldset>
  );
};

export default SharedEditor;
