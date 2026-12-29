import { closeHistory } from "@tiptap/pm/history";
import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/react";
import {
  CircleAlertIcon,
  CopyIcon,
  FileIcon,
  ImageIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { createContext, use, useEffect, useId, useRef, useState } from "react";
import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { FetchedIcon, LinkDraftIcon } from "@/components/ui/icons";
import { webUrl } from "@/features/items/content/schema";
import { DownloadButton } from "@/features/items/ui/components/content/detail-actions";
import { originalImageSize } from "@/features/items/ui/components/content/image-size";
import { RegionCommentItemContext } from "@/features/items/ui/components/content/stored-image";
import { cn } from "@/lib/utils";

import { CaptureImagePreview } from "./draft-image";

// What a Link block says about an invalid URL once a save has checked it;
// null until then, so typing is never interrupted.
export const LinkProblemContext = createContext<string | null>(null);

// Whether the page behind the draft's link is being read or has been read.
export const LinkStatusContext = createContext<"fetching" | "fetched" | null>(
  null
);

// Whether blocks can be edited. The editor doesn't redraw its blocks when it is
// locked for a save or unlocked after one, so their controls follow this.
export const EditableContext = createContext(true);

const attribute = (props: NodeViewProps, name: string) => {
  const value: unknown = props.node.attrs[name];
  return typeof value === "string" ? value : "";
};

// Paper writes sizes the way file managers do: "842 KB", "2.4 MB".
const fileSize = (bytes: number) => {
  if (bytes < 1000) {
    return `${bytes} B`;
  }
  const unit = bytes < 1_000_000 ? "KB" : "MB";
  const size = bytes / (unit === "KB" ? 1000 : 1_000_000);
  return `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(size)} ${unit}`;
};

const languages = [
  "Plain text",
  "Bash",
  "CSS",
  "Diff",
  "HTML",
  "JavaScript",
  "JSON",
  "JSX",
  "Markdown",
  "Python",
  "SQL",
  "TSX",
  "TypeScript",
  "YAML",
];

// Enter in a block's field goes on writing: from the fields above the code into
// it, and from any other on a line after the block.
const continueFrom = (
  { editor, getPos, node }: NodeViewProps,
  field: string
) => {
  const pos = getPos();
  if (pos === undefined) {
    return;
  }
  const after = pos + node.nodeSize;
  const { doc } = editor.state;
  if (!node.isAtom && field !== "usage") {
    editor.commands.setTextSelection(pos + 1);
  } else if (doc.nodeAt(after)?.type.name === "paragraph") {
    editor.commands.setTextSelection(after + 1);
  } else {
    editor
      .chain()
      .insertContentAt(after, { type: "paragraph" })
      .setTextSelection(after + 1)
      .run();
  }
  // At once: Tiptap's focus command waits a frame, and typing doesn't.
  editor.view.focus();
};

// A borderless attribute field: the block itself is the frame, so inputs read
// as text until they are focused.
const AttributeInput = ({
  props,
  name,
  label,
  className,
  ...rest
}: {
  props: NodeViewProps;
  name: string;
  label: string;
} & Omit<ComponentProps<"input">, "name" | "value" | "onChange">) => (
  <input
    {...rest}
    aria-label={label}
    value={attribute(props, name)}
    disabled={!use(EditableContext)}
    onChange={(event) => {
      props.updateAttributes({
        [name]: event.target.value || (name === "url" ? "" : null),
      });
    }}
    onKeyDown={(event) => {
      if (event.key === "Enter" && !event.nativeEvent.isComposing) {
        // Enter would submit the form around the editor.
        event.preventDefault();
        continueFrom(props, name);
      }
    }}
    className={cn(
      "min-w-0 rounded-xs bg-transparent outline-none placeholder:text-subtle-foreground focus-visible:focus-ring disabled:cursor-not-allowed",
      className
    )}
  />
);

const removeNode = (props: NodeViewProps) => {
  const pos = props.getPos();
  if (pos !== undefined && props.editor.isEditable) {
    props.editor.view.dispatch(
      closeHistory(props.editor.state.tr.delete(pos, pos + props.node.nodeSize))
    );
    // The pressed button is gone; undo and typing go on in the editor. On a
    // touch screen that would open the keyboard.
    if (window.matchMedia("(pointer: fine)").matches) {
      props.editor.view.focus();
    }
  }
};

const RemoveNode = ({
  props,
  icon: Icon = Trash2Icon,
  className,
}: {
  props: NodeViewProps;
  icon?: typeof Trash2Icon;
  className?: string;
}) => (
  <Button
    type="button"
    variant="ghost"
    size="icon-sm"
    className={cn(
      "size-7 shrink-0 text-subtle-foreground hover:text-foreground",
      className
    )}
    disabled={!use(EditableContext)}
    aria-label="Remove block"
    onClick={() => {
      removeNode(props);
    }}
  >
    <Icon className="size-3.5" />
  </Button>
);

export const CodeNodeView = (props: NodeViewProps) => {
  const id = useId();
  const lines = Math.max(1, props.node.textContent.split("\n").length);
  return (
    <NodeViewWrapper className="flex flex-col overflow-hidden rounded-[10px] border border-divider bg-code">
      <div
        contentEditable={false}
        className="flex h-12 shrink-0 items-center gap-2.5 border-b border-divider px-3"
      >
        <div className="flex h-7 w-60 min-w-0 items-center gap-2 rounded-sm border border-border bg-background px-2.5 focus-within:focus-ring">
          <FileIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-subtle-foreground"
          />
          <AttributeInput
            props={props}
            name="filename"
            label="Filename"
            placeholder="filename"
            className="h-6 flex-1 font-mono text-sm text-foreground"
          />
        </div>
        <span className="flex-1" />
        <AttributeInput
          props={props}
          name="language"
          label="Language"
          placeholder="Language"
          list={`${id}-languages`}
          className="field-sizing-content h-7 w-auto min-w-16 text-right text-sm text-foreground"
        />
        <datalist id={`${id}-languages`}>
          {languages.map((language) => (
            <option key={language} value={language}>
              {language}
            </option>
          ))}
        </datalist>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-[26px] shrink-0 text-subtle-foreground hover:text-foreground"
          aria-label="Copy code"
          onClick={() => {
            void navigator.clipboard
              .writeText(props.node.textContent)
              .catch(() => {
                /* Clipboard access can be denied; the code stays selectable. */
              });
          }}
        >
          <CopyIcon className="size-3.5" />
        </Button>
        <RemoveNode props={props} />
      </div>
      <div className="flex gap-4 px-4 py-3.5">
        <div
          contentEditable={false}
          aria-hidden="true"
          className="shrink-0 text-right font-mono text-sm leading-mono whitespace-pre! text-code-line-number select-none"
        >
          {Array.from({ length: lines }, (_, index) => index + 1).join("\n")}
        </div>
        <NodeViewContent<"pre">
          as="pre"
          className="min-w-0 flex-1 overflow-x-auto rounded-none! bg-transparent! p-0! font-mono text-sm leading-mono whitespace-pre! text-code-foreground"
        />
      </div>
      <div
        contentEditable={false}
        className="flex min-h-[38px] items-center gap-2.5 border-t border-divider px-3.5 py-2"
      >
        <span className="w-11 shrink-0 text-[12px] leading-4 text-subtle-foreground">
          Usage
        </span>
        <AttributeInput
          props={props}
          name="usage"
          label="Usage"
          placeholder="Where or how to use it"
          className="flex-1 text-sm text-muted-foreground"
        />
      </div>
    </NodeViewWrapper>
  );
};

export const LinkNodeView = (props: NodeViewProps) => {
  const id = useId();
  const problem = use(LinkProblemContext);
  const status = use(LinkStatusContext);
  const url = attribute(props, "url");
  // An existing Item saves while the owner types; the field waits for the end
  // before it calls the URL wrong.
  const autosaved = use(RegionCommentItemContext) !== null;
  const [typing, setTyping] = useState(url === "");
  const invalid =
    problem !== null &&
    !(autosaved && typing) &&
    !webUrl.safeParse(url).success;
  // A new Link block asks for its address first. The command that added it
  // focuses the editor in the next frame.
  const field = useRef<HTMLInputElement>(null);
  const added = useRef(url === "");
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (added.current) {
        added.current = false;
        field.current?.focus();
      }
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <NodeViewWrapper
      contentEditable={false}
      className={cn(
        "flex flex-col gap-2",
        (invalid || status !== null) && "mb-1"
      )}
    >
      <div
        className={cn(
          "group flex h-10 items-center gap-3 rounded-sm border border-border-strong bg-background px-1.5",
          status !== null && "pr-3.5",
          invalid && "border-destructive pr-3.5"
        )}
      >
        <span
          data-drag-handle
          className="flex h-7 shrink-0 cursor-grab items-center gap-1.5 rounded-sm bg-accent px-2.5 text-sm font-semibold text-foreground"
        >
          <LinkDraftIcon aria-hidden="true" className="size-3.5 stroke-[2.4]" />
          Link
        </span>
        <AttributeInput
          props={props}
          ref={field}
          name="url"
          label="Link URL"
          onInput={() => {
            setTyping(true);
          }}
          onBlur={() => {
            setTyping(false);
          }}
          placeholder="https://…"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? id : undefined}
          className="flex-1 truncate font-mono text-sm text-foreground"
        />
        <RemoveNode
          props={props}
          icon={XIcon}
          className={cn(
            "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 disabled:opacity-0 pointer-coarse:opacity-100",
            // Covers the end of the URL, so showing it moves nothing.
            status !== null && "-ml-10 bg-background hover:bg-background"
          )}
        />
        {status !== null && (
          <output
            className={cn(
              "flex shrink-0 items-center gap-1.5 text-label",
              status === "fetched" ? "text-success" : "text-subtle-foreground"
            )}
          >
            {status === "fetched" && (
              <FetchedIcon
                aria-hidden="true"
                className="size-3.5 stroke-[2.7]"
              />
            )}
            {status === "fetched" ? "Fetched" : "Fetching…"}
          </output>
        )}
        {invalid && (
          <CircleAlertIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-destructive"
          />
        )}
      </div>
      {invalid && (
        <p
          id={id}
          role="alert"
          className="flex items-center gap-2 text-label text-foreground"
        >
          <CircleAlertIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-destructive"
          />
          {problem}
        </p>
      )}
    </NodeViewWrapper>
  );
};

interface ImageSize {
  width: number;
  height: number;
}

const ImageNodeView = ({
  props,
  file,
  inheritedImageSize,
}: {
  props: NodeViewProps;
  file?: File;
  inheritedImageSize?: ImageSize;
}) => {
  const [dimensions, setDimensions] = useState<ImageSize>();
  const [attempt, setAttempt] = useState(0);
  const item = use(RegionCommentItemContext);
  const stored =
    item?.imageSizes?.[attribute(props, "assetId")] ?? inheritedImageSize;
  const filename = attribute(props, "filename");
  const size: unknown = props.node.attrs.size;
  const meta = [
    filename,
    typeof size === "number" ? fileSize(size) : undefined,
    dimensions ? `${dimensions.width}×${dimensions.height}` : undefined,
  ].filter(Boolean);
  return (
    <NodeViewWrapper
      contentEditable={false}
      className="flex flex-col overflow-hidden rounded-lg border border-border"
    >
      {/* Safari starts a drag from the frame, but not from an image that can't
      be dragged itself, so presses go through the image. */}
      <div
        data-drag-handle
        className="relative flex min-h-40 cursor-grab items-center justify-center bg-card p-5"
      >
        {file ? (
          <CaptureImagePreview
            file={file}
            alt={attribute(props, "alt")}
            onDimensions={setDimensions}
          />
        ) : (
          <img
            // An image put back is served again once that change is saved.
            src={`/api/assets/${attribute(props, "assetId")}?view=screen${attempt === 0 ? "" : `&attempt=${attempt}`}`}
            alt={attribute(props, "alt") || filename}
            draggable={false}
            onError={() => {
              if (attempt < 5) {
                setTimeout(() => {
                  setAttempt((current) => current + 1);
                }, 800);
              }
            }}
            className="pointer-events-none max-h-[260px] max-w-full rounded-sm object-contain"
            onLoad={({ currentTarget }) => {
              setDimensions(
                originalImageSize(currentTarget, stored) ?? undefined
              );
            }}
          />
        )}
        <button
          type="button"
          aria-label="Remove block"
          disabled={!use(EditableContext)}
          className="absolute top-3 right-3 flex h-8 items-center gap-1.5 rounded-md border border-destructive-border bg-popover px-2.5 text-sm font-medium text-destructive shadow-[0_2px_8px_#00000059] transition-colors outline-none hover:bg-destructive-ghost-hover focus-visible:focus-ring disabled:opacity-disabled"
          onClick={() => {
            removeNode(props);
          }}
        >
          <Trash2Icon aria-hidden="true" className="size-3.5" />
          Remove
        </button>
      </div>
      <div className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 bg-accent px-4 py-2">
        <ImageIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
        <span className="min-w-0 font-mono text-sm wrap-anywhere text-foreground">
          {meta.join(" · ")}
        </span>
        <span className="flex-1" />
        {/* An existing Item uploads it as soon as it is added. */}
        {file && item === null && (
          <span className="shrink-0 text-sm text-subtle-foreground">
            Local preview · uploads on Save
          </span>
        )}
      </div>
      <div className="flex min-h-9 flex-wrap items-center gap-x-4 border-t border-divider bg-accent px-4">
        <AttributeInput
          props={props}
          name="alt"
          label="Alt text"
          placeholder="Add alt text"
          className="h-9 flex-1 text-[12px] leading-4 text-muted-foreground"
        />
        <AttributeInput
          props={props}
          name="relativePath"
          label="File path"
          placeholder="File path"
          className="h-9 flex-1 font-mono text-[12px] leading-4 text-subtle-foreground"
        />
      </div>
    </NodeViewWrapper>
  );
};

const FileNodeView = ({
  props,
  inherited,
}: {
  props: NodeViewProps;
  inherited?: boolean;
}) => {
  const size: unknown = props.node.attrs.size;
  const filename = attribute(props, "filename");
  return (
    <NodeViewWrapper
      contentEditable={false}
      className="flex min-h-14 items-center gap-3 rounded-[10px] border border-border bg-card px-3.5 py-2"
    >
      <span
        data-drag-handle
        className="flex size-8 shrink-0 cursor-grab items-center justify-center rounded-sm bg-accent"
      >
        <FileIcon aria-hidden="true" className="size-4 text-muted-foreground" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-mono text-sm wrap-anywhere text-foreground">
          {filename}
        </span>
        <AttributeInput
          props={props}
          name="relativePath"
          label="File path"
          placeholder="File path"
          className="h-6 font-mono text-[12px] leading-4 text-subtle-foreground"
        />
        <span className="sr-only">
          Preview unavailable. Original file will be retained.
        </span>
      </div>
      {typeof size === "number" && (
        <span className="shrink-0 font-mono text-[12px] leading-4 text-muted-foreground">
          {fileSize(size)}
        </span>
      )}
      {inherited === true && (
        <DownloadButton
          path={`/api/assets/${attribute(props, "assetId")}`}
          filename={filename}
          label={`Download ${filename}`}
          variant="ghost"
          size="icon-sm"
        />
      )}
      <RemoveNode props={props} icon={XIcon} />
    </NodeViewWrapper>
  );
};

export const AssetNodeView = ({
  props,
  file,
  inherited,
  inheritedImageSize,
}: {
  props: NodeViewProps;
  file?: File;
  inherited?: boolean;
  inheritedImageSize?: ImageSize;
}) =>
  props.node.type.name === "image" ? (
    <ImageNodeView
      props={props}
      file={file}
      inheritedImageSize={inheritedImageSize}
    />
  ) : (
    <FileNodeView props={props} inherited={inherited} />
  );
