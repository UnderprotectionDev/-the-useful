import { renderJSONContentToReactElement } from "@tiptap/static-renderer/json/react";
import {
  Check,
  ChevronsUpDown,
  Copy,
  ExternalLinkIcon,
  File,
  FileCode,
  WrapText,
} from "lucide-react";
import {
  Children,
  createContext,
  use,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { toast } from "@/components/ui/toast";
import { isTextMediaType } from "@/features/assets/public";
import {
  displayTextColor,
  highlightInk,
} from "@/features/items/content/formatting";
import type {
  AssetAttributes,
  ContentDocument,
  ContentMark,
  ContentNode,
} from "@/features/items/content/schema";
import {
  contentFilePresentation,
  originalText,
} from "@/features/items/content/serialization";
import { formatOrigin } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";
import { cn } from "@/lib/utils";

import { DownloadContent } from "./detail-actions";
import { languageNames } from "./file-language";
import { useOriginalFileText } from "./file-text-query";
import { StoredImage } from "./stored-image";

export const HighlightedCode = ({
  text,
  language,
  label,
  className,
  preview = false,
  lineNumbers = false,
  wrap = false,
  maxLines,
  startLine = 1,
}: {
  text: string;
  language: string;
  label: string;
  className?: string;
  /** A decorative thumbnail inside a link: not a separate keyboard stop. */
  preview?: boolean;
  lineNumbers?: boolean;
  wrap?: boolean;
  // Highlights the whole text, then shows only the first lines.
  maxLines?: number;
  startLine?: number;
}) => {
  const lines = useHighlightedCode(text, language);
  return (
    <CodeBlockContent
      aria-label={label}
      className={className}
      lineNumbers={lineNumbers}
      startLine={startLine}
      wrap={wrap}
      {...(preview && { tabIndex: -1 })}
    >
      {lines
        .slice(
          startLine - 1,
          maxLines === undefined ? undefined : startLine - 1 + maxLines
        )
        .map((line, index) => (
          <CodeBlockLine key={index}>{line}</CodeBlockLine>
        ))}
    </CodeBlockContent>
  );
};

const foldedLines = 13;
const lineCount = (text: string) => text.replace(/\n$/u, "").split("\n").length;

const languageLabel = (
  language: string | null | undefined,
  filename?: string | null
) => (language ?? filename?.split(".").at(-1) ?? "").toUpperCase();

const CopyCode = ({ value, label }: { value: string; label: string }) => {
  const [copied, setCopied] = useState(false);
  useEffect((): (() => void) | undefined => {
    if (!copied) {
      return undefined;
    }
    const timeout = setTimeout(() => {
      setCopied(false);
    }, 2000);
    return () => {
      clearTimeout(timeout);
    };
  }, [copied]);
  return (
    <Button
      variant="outline"
      size="sm"
      aria-label={label}
      className="h-7 gap-2 px-3"
      onClick={() => {
        void (async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
          } catch {
            toast.add({
              title: "Copy failed",
              description: "Select the original text to copy it manually.",
              type: "error",
            });
          }
        })();
      }}
    >
      {copied ? (
        <Check aria-hidden="true" className="text-success" />
      ) : (
        <Copy aria-hidden="true" className="text-muted-foreground" />
      )}
      <span aria-live="polite">{copied ? "Copied" : "Copy code"}</span>
    </Button>
  );
};

// When every block is one Agent's, file headers name it instead of a label
// above each block (Paper 14.5): keyed by code filename or stored asset ID.
interface FileOrigins {
  name: string;
  // File key (code filename or asset ID) to the day it was added, if known.
  files: ReadonlyMap<string, string | undefined>;
  // The first stored text file opens; later ones start folded (Paper 14.5).
  firstStored?: string;
}
// When the Agent saved and last revised the Item, for file header dates.
export interface AgentFileDates {
  created: string;
  revision?: { at: string; files: string[] } | null;
}
const FileOriginContext = createContext<FileOrigins | undefined>(undefined);
const shortDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const useFileOrigin = (key: string | null | undefined) => {
  const origins = use(FileOriginContext);
  if (key === null || key === undefined || origins?.files.has(key) !== true) {
    return null;
  }
  const day = origins.files.get(key);
  return {
    label: [
      origins.name,
      ...(day === undefined ? [] : [shortDay.format(new Date(day))]),
    ].join(" · "),
    first: origins.firstStored === key,
  };
};

const CodeContent = ({
  node,
  number,
}: {
  node: Extract<ContentNode, { type: "codeBlock" }>;
  number: number;
}) => {
  const text = originalText(node);
  const { language, filename, usage } = node.attrs ?? {};
  const [wrap, setWrap] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const lines = lineCount(text);
  const foldable = lines > foldedLines + 2;
  const title = filename ?? `Code ${number}`;
  const kind = languageLabel(language, filename);
  const origin = useFileOrigin(filename);
  const stored =
    filename === undefined || filename === null
      ? undefined
      : use(CodeFileContext).get(filename);
  return (
    <CodeBlock className="max-w-[760px] border-divider">
      <CodeBlockHeader className="h-11 gap-2.5 border-b border-divider pt-0 pr-2 pl-4">
        <File aria-hidden="true" className="size-3.5 shrink-0" />
        <CodeBlockTitle className="font-mono text-label font-normal">
          {title}
        </CodeBlockTitle>
        <span className="shrink-0 text-caption text-subtle-foreground">
          {[kind, `${lines} ${lines === 1 ? "line" : "lines"}`, origin?.label]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <CodeBlockActions className="m-0 gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={wrap}
            className="h-7 px-2.5 text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground"
            onClick={() => {
              setWrap(!wrap);
            }}
          >
            <WrapText aria-hidden="true" />
            Wrap
          </Button>
          <CopyCode value={text} label={`Copy code ${number}`} />
          {stored !== undefined && (
            <DownloadContent
              assetId={stored.assetId}
              filename={stored.filename}
            />
          )}
        </CodeBlockActions>
      </CodeBlockHeader>
      {usage !== undefined && usage !== null && usage !== "" && (
        <div className="flex items-baseline gap-3 border-b border-divider px-4 py-2.5">
          <span className="w-14 shrink-0 text-caption text-subtle-foreground">
            Usage
          </span>
          <p className="min-w-0 flex-1 text-label wrap-break-word whitespace-pre-wrap text-muted-foreground">
            {usage}
          </p>
        </div>
      )}
      <HighlightedCode
        text={text}
        language={language ?? ""}
        label={title}
        lineNumbers
        wrap={wrap}
        maxLines={foldable && !expanded ? foldedLines : undefined}
        className="px-4 pt-4 pb-4 group-has-data-[slot=code-block-header]/code-block:pt-4"
      />
      {foldable && (
        <button
          type="button"
          aria-expanded={expanded}
          className="flex h-10 shrink-0 items-center gap-2 border-t border-divider bg-sidebar pl-4 text-left text-label font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:focus-ring"
          onClick={() => {
            setExpanded(!expanded);
          }}
        >
          <ChevronsUpDown aria-hidden="true" className="size-3.5" />
          {expanded
            ? "Show fewer lines"
            : `Show ${lines - foldedLines} more lines`}
        </button>
      )}
    </CodeBlock>
  );
};

const fileKind = (filename: string) =>
  filename.includes(".")
    ? (filename.split(".").at(-1) ?? "").toUpperCase()
    : "";

export const formatBytes = (size: number) => {
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
};

// A stored file inside Content: one row with its name, kind and size.
// An Agent's stored text file reads as code (Paper 14.5). The original
// bytes load on demand; Copy and the header use the full stored text.
const StoredCodeFile = ({
  attrs,
  origin,
}: {
  attrs: AssetAttributes;
  origin: NonNullable<ReturnType<typeof useFileOrigin>>;
}) => {
  const [open, setOpen] = useState(origin.first);
  const [wrap, setWrap] = useState(false);
  const text = useOriginalFileText(attrs.assetId, true);
  const title = attrs.relativePath ?? attrs.filename;
  const extension = attrs.filename.split(".").at(-1) ?? "";
  return (
    <CodeBlock className="max-w-[760px] border-divider">
      <CodeBlockHeader
        className={cn(
          "h-11 gap-2.5 pt-0 pr-2 pl-4",
          (open || text.isError) && "border-b border-divider"
        )}
      >
        <File aria-hidden="true" className="size-3.5 shrink-0" />
        <CodeBlockTitle className="text-label font-normal">
          {title}
        </CodeBlockTitle>
        <span className="shrink-0 text-caption text-subtle-foreground">
          {[
            languageNames.get(extension) ?? extension.toUpperCase(),
            origin.label,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <CodeBlockActions className="m-0 ml-auto gap-1">
          {open && (
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={wrap}
              className="h-7 px-2.5 text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground"
              onClick={() => {
                setWrap(!wrap);
              }}
            >
              <WrapText aria-hidden="true" />
              Wrap
            </Button>
          )}
          <CopyCode value={text.data ?? ""} label={`Copy ${title}`} />
        </CodeBlockActions>
      </CodeBlockHeader>
      {open && text.data !== undefined && (
        <HighlightedCode
          text={text.data.replace(/\n$/u, "")}
          language={extension}
          label={title}
          lineNumbers
          wrap={wrap}
          className="px-4 pt-4 pb-4 group-has-data-[slot=code-block-header]/code-block:pt-4"
        />
      )}
      {open && text.isPending && <output className="p-4">Loading file…</output>}
      {text.isError && (
        <div className="p-4">
          <RetryAlert
            message={`Unable to load ${title}.`}
            pending={text.isFetching}
            onRetry={() => {
              void text.refetch();
            }}
          />
        </div>
      )}
      {!origin.first && (
        <button
          type="button"
          aria-expanded={open}
          className="flex h-10 shrink-0 items-center gap-2 border-t border-divider bg-sidebar pl-4 text-left text-label font-medium text-muted-foreground outline-none first:border-t-0 hover:text-foreground focus-visible:focus-ring"
          onClick={() => {
            setOpen(!open);
          }}
        >
          <ChevronsUpDown aria-hidden="true" className="size-3.5" />
          {open ? "Hide file" : "Show file"}
        </button>
      )}
    </CodeBlock>
  );
};

const StoredFileRow = ({ node }: { node: { attrs: AssetAttributes } }) => {
  const origin = useFileOrigin(node.attrs.assetId);
  if (origin !== null && isTextMediaType(node.attrs.mediaType)) {
    return <StoredCodeFile attrs={node.attrs} origin={origin} />;
  }
  return (
    <div className="flex w-full max-w-[760px] items-center gap-3 rounded-md border border-divider bg-code px-4 py-3">
      <FileCode
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
      <div className="min-w-0 flex-1">
        <p className="text-label font-medium wrap-break-word">
          {node.attrs.filename}
        </p>
        <p className="text-caption text-subtle-foreground">
          {[
            node.attrs.relativePath,
            fileKind(node.attrs.filename),
            formatBytes(node.attrs.size),
            origin?.label,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <DownloadContent
        assetId={node.attrs.assetId}
        filename={node.attrs.filename}
      />
    </div>
  );
};

const FileContent = ({
  node,
}: {
  node: Extract<ContentNode, { type: "image" | "file" }>;
}) =>
  node.type === "image" ? (
    <StoredImage
      key={node.attrs.assetId}
      assetId={node.attrs.assetId}
      filename={node.attrs.filename}
      alt={node.attrs.alt}
    />
  ) : (
    <StoredFileRow node={node} />
  );

export const ExternalContentLink = ({ url }: { url: string }) => (
  <a
    href={url}
    target="_blank"
    rel="noreferrer"
    className="inline-flex items-baseline gap-1 wrap-anywhere text-link underline"
  >
    {url}
    <ExternalLinkIcon aria-hidden="true" className="size-3 shrink-0" />
  </a>
);

const blockNumber = (node: ContentNode, parent?: ContentNode) =>
  parent && "content" in parent ? (parent.content?.indexOf(node) ?? 0) + 1 : 1;

const listStyles = {
  "1": "list-decimal",
  a: "list-[lower-alpha]",
  A: "list-[upper-alpha]",
  i: "list-[lower-roman]",
  I: "list-[upper-roman]",
};
const cellAlignment = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

const textAlignment = { ...cellAlignment, justify: "text-justify" };
const headingSize = {
  1: "text-h1 font-bold",
  2: "text-h2 font-bold",
  3: "text-title font-semibold",
  4: "text-body font-semibold",
  5: "text-label font-semibold",
  6: "text-label font-semibold text-muted-foreground",
};

const documentLayout =
  "flex w-full flex-col items-start gap-8 [&>h1+*]:-mt-4 [&>h2+*]:-mt-4 [&>h3+*]:-mt-5";

const contentMapping: Parameters<
  typeof renderJSONContentToReactElement<ContentMark, ContentNode>
>[0] = {
  nodeMapping: {
    doc: ({ children }) => <div className={documentLayout}>{children}</div>,
    text: ({ node }) => (node.type === "text" ? node.text : null),
    hardBreak: () => <br />,
    horizontalRule: () => <hr className="my-4 border-t" />,
    paragraph: ({ node, children }) => (
      <p
        className={cn(
          "max-w-(--container-reading) text-body/[26px] wrap-break-word whitespace-pre-wrap",
          node.type === "paragraph" &&
            textAlignment[node.attrs?.textAlign ?? "left"]
        )}
      >
        {children}
      </p>
    ),
    heading: ({ node, children }) => {
      if (node.type !== "heading") {
        return null;
      }
      const Heading = `h${node.attrs.level}` as const;
      return (
        <Heading
          className={cn(
            "max-w-(--container-reading) wrap-break-word",
            headingSize[node.attrs.level],
            textAlignment[node.attrs.textAlign ?? "left"]
          )}
        >
          {children}
        </Heading>
      );
    },
    blockquote: ({ children }) => (
      <blockquote className="max-w-(--container-reading) space-y-2 border-l-2 border-border-badge pl-4 text-body/[26px] text-muted-foreground">
        {children}
      </blockquote>
    ),
    bulletList: ({ children }) => (
      <ul className="max-w-(--container-reading) list-disc space-y-1.5 pl-6 text-body/[26px] marker:text-muted-foreground in-[li]:mt-1.5">
        {children}
      </ul>
    ),
    orderedList: ({ node, children }) =>
      node.type === "orderedList" ? (
        <ol
          start={node.attrs?.start}
          type={node.attrs?.type ?? undefined}
          className={cn(
            "max-w-(--container-reading) space-y-3.5 pl-8 text-body/[26px] marker:text-subtle-foreground in-[li]:mt-1.5",
            listStyles[node.attrs?.type ?? "1"]
          )}
        >
          {children}
        </ol>
      ) : null,
    listItem: ({ children }) => <li>{children}</li>,
    taskList: ({ children }) => <ul className="space-y-1 pl-2">{children}</ul>,
    taskItem: ({ node, children }) =>
      node.type === "taskItem" ? (
        <li className="flex items-start gap-2">
          <span aria-hidden="true">{node.attrs.checked ? "☑" : "☐"}</span>
          <span className="sr-only">
            {node.attrs.checked ? "Completed" : "Incomplete"}
          </span>
          <div>{children}</div>
        </li>
      ) : null,
    table: ({ children }) => (
      <div className="w-full max-w-[760px] overflow-x-auto rounded-md border border-divider">
        <table className="w-full border-collapse text-label">
          <tbody>{children}</tbody>
        </table>
      </div>
    ),
    tableRow: ({ children }) => <tr>{children}</tr>,
    tableCell: ({ node, children }) =>
      node.type === "tableCell" ? (
        <td
          colSpan={node.attrs?.colspan}
          rowSpan={node.attrs?.rowspan}
          className={cn(
            "border-t border-divider px-4 py-2.5",
            cellAlignment[node.attrs?.align ?? "left"]
          )}
        >
          {children}
        </td>
      ) : null,
    tableHeader: ({ node, children }) =>
      node.type === "tableHeader" ? (
        <th
          colSpan={node.attrs?.colspan}
          rowSpan={node.attrs?.rowspan}
          className={cn(
            "bg-sidebar px-4 py-2.5 text-caption font-normal text-subtle-foreground",
            cellAlignment[node.attrs?.align ?? "left"]
          )}
        >
          {children}
        </th>
      ) : null,
    codeBlock: ({ node, parent }) =>
      node.type === "codeBlock" ? (
        <CodeContent node={node} number={blockNumber(node, parent)} />
      ) : null,
    linkBlock: ({ node }) =>
      node.type === "linkBlock" ? (
        <div className="w-full max-w-[760px] space-y-2 rounded-md border border-divider p-4">
          <p className="text-caption text-subtle-foreground">
            External link · Not stored in Library
          </p>
          <ExternalContentLink url={node.attrs.url} />
        </div>
      ) : null,
    image: ({ node }) =>
      node.type === "image" ? <FileContent node={node} /> : null,
    file: ({ node }) =>
      node.type === "file" ? <FileContent node={node} /> : null,
  },
  markMapping: {
    bold: ({ children }) => <strong>{children}</strong>,
    italic: ({ children }) => <em>{children}</em>,
    strike: ({ children }) => <s>{children}</s>,
    underline: ({ children }) => <u>{children}</u>,
    textStyle: ({ mark, children }): ReactNode =>
      mark.type === "textStyle" ? (
        <span
          data-color={mark.attrs.color ?? undefined}
          style={{
            color:
              typeof mark.attrs.color === "string"
                ? displayTextColor(mark.attrs.color)
                : undefined,
            fontFamily: mark.attrs.fontFamily ?? undefined,
            fontSize: mark.attrs.fontSize ?? undefined,
          }}
        >
          {children}
        </span>
      ) : (
        children
      ),
    highlight: ({ mark, children }): ReactNode =>
      mark.type === "highlight" ? (
        <mark
          className="rounded-sm"
          data-color={mark.attrs?.color ?? undefined}
          style={{
            backgroundColor: mark.attrs?.color ?? "#fef08a",
            color: highlightInk,
          }}
        >
          {children}
        </mark>
      ) : (
        children
      ),
    code: ({ children }) => (
      <code className="rounded-xs bg-secondary px-1.5 py-px font-mono text-mono text-code-foreground">
        {children}
      </code>
    ),
    link: ({ mark, children }) =>
      mark.type === "link" ? (
        <a
          href={mark.attrs.href}
          className="text-link underline"
          target="_blank"
          rel="noreferrer"
        >
          {children}
        </a>
      ) : null,
  },
};
const encodedLength = (text: string) => new TextEncoder().encode(text).length;

// Stored files that hold the text of a code block beside them (same name and
// size, give or take a final newline). The code block already shows and
// copies that text, so the reading view lists the file only once, under
// Stored files.
const codeBlockFiles = (document: ContentDocument) => {
  const blocks = document.doc.content ?? [];
  const code = blocks.flatMap((node) =>
    node.type === "codeBlock" &&
    node.attrs?.filename !== undefined &&
    node.attrs.filename !== null
      ? [
          {
            filename: node.attrs.filename,
            size: encodedLength(originalText(node)),
          },
        ]
      : []
  );
  return new Map(
    blocks.flatMap((node) =>
      node.type === "file" &&
      code.some(
        ({ filename, size }) =>
          filename === node.attrs.filename &&
          Math.abs(size - node.attrs.size) <= 1
      )
        ? [[node.attrs.filename, node.attrs] as const]
        : []
    )
  );
};

// The stored original behind each code block whose file row is hidden, so the
// code block itself offers its download.
const CodeFileContext = createContext<ReadonlyMap<string, AssetAttributes>>(
  new Map()
);

// How the reading view presents stored files. A files-only Item reads as its
// file tree. Mixed Content keeps its figures and file rows in place, and an
// Item with several pathed files also gets the tree (spec 25), whose rows
// replace those files' inline rows.
export const readingFiles = (
  detail: Pick<ItemDetail, "content" | "itemType" | "agentContributions">
) => {
  const presentation = contentFilePresentation(
    detail.content,
    detail.itemType === "Reusable Part",
    detail.agentContributions?.contentBlocks.length ?? 0
  );
  const { files, filesOnly } = presentation;
  const pathed = files.filter(({ attrs }) => Boolean(attrs.relativePath));
  // Loose top-level files read in place (Paper 14.5); folders need the tree.
  const several =
    pathed.length > 1 &&
    pathed.some(({ attrs }) => attrs.relativePath?.includes("/") === true)
      ? pathed
      : [];
  const tree = filesOnly ? files : several;
  const hidden = new Set([
    ...[...codeBlockFiles(detail.content).values()].map(
      ({ assetId }) => assetId
    ),
    ...(filesOnly
      ? []
      : tree.flatMap(({ type, attrs }) =>
          type === "file" ? [attrs.assetId] : []
        )),
  ]);
  return { ...presentation, tree, hidden };
};

const allAgentBlocks = (
  blocks: ContentNode[],
  contribution: ItemDetail["agentContributions"]
) =>
  contribution !== undefined &&
  blocks.every((_node, index) => contribution.contentBlocks.includes(index));

const fileOrigins = (
  document: ContentDocument,
  contribution: ItemDetail["agentContributions"],
  dates: AgentFileDates | undefined
): FileOrigins | undefined => {
  const blocks = document.doc.content ?? [];
  if (!contribution || !allAgentBlocks(blocks, contribution)) {
    return undefined;
  }
  const added = new Set(dates?.revision?.files);
  const day = (name: string) =>
    added.has(name) ? dates?.revision?.at : dates?.created;
  const files = new Map<string, string | undefined>();
  let firstStored: string | undefined;
  for (const node of blocks) {
    if (node.type === "codeBlock" && typeof node.attrs?.filename === "string") {
      files.set(node.attrs.filename, day(node.attrs.filename));
    } else if (node.type === "file" || node.type === "image") {
      files.set(
        node.attrs.assetId,
        day(node.attrs.relativePath ?? node.attrs.filename)
      );
      if (
        firstStored === undefined &&
        node.type === "file" &&
        isTextMediaType(node.attrs.mediaType)
      ) {
        firstStored = node.attrs.assetId;
      }
    }
  }
  return {
    name: contribution.origin.slice(contribution.origin.indexOf(":") + 1),
    files,
    firstStored,
  };
};

// "TypeScript · Codex · 3 Dec" for an Agent's stored file, as file headers
// show it; undefined when the Content mixes origins.
export const agentFileLabel = (
  detail: Pick<
    ItemDetail,
    "content" | "agentContributions" | "createdAt" | "agentRevision"
  >,
  attrs: AssetAttributes
) => {
  const origins = fileOrigins(detail.content, detail.agentContributions, {
    created: detail.createdAt,
    revision: detail.agentRevision,
  });
  if (origins?.files.has(attrs.assetId) !== true) {
    return null;
  }
  const extension = attrs.filename.split(".").at(-1) ?? "";
  const day = origins.files.get(attrs.assetId);
  return [
    languageNames.get(extension) ?? extension.toUpperCase(),
    origins.name,
    ...(day === undefined ? [] : [shortDay.format(new Date(day))]),
  ].join(" · ");
};

const renderContent = ({
  document,
  contribution,
  hiddenFiles,
  renderText,
}: {
  document: ContentDocument;
  contribution?: ItemDetail["agentContributions"];
  // Top-level file blocks shown elsewhere on the page.
  hiddenFiles?: ReadonlySet<string>;
  renderText?: (node: Extract<ContentNode, { type: "text" }>) => ReactNode;
}): ReactNode => {
  const blocks = document.doc.content ?? [];
  const hidden = new Set(
    blocks.flatMap((node, index) =>
      node.type === "file" && hiddenFiles?.has(node.attrs.assetId) === true
        ? [index]
        : []
    )
  );
  // Per-block labels separate mixed origins; when every block is the
  // Agent's, the byline and file headers name it (Paper 14.5).
  const attributed = new Set(
    allAgentBlocks(blocks, contribution) ? [] : contribution?.contentBlocks
  );
  const nodeMapping =
    renderText === undefined
      ? contentMapping.nodeMapping
      : {
          ...contentMapping.nodeMapping,
          text: ({ node }: { node: ContentNode }): ReactNode =>
            node.type === "text" ? renderText(node) : null,
        };
  const mapping =
    hidden.size > 0 || (contribution && attributed.size > 0)
      ? {
          ...contentMapping,
          nodeMapping: {
            ...nodeMapping,
            doc: ({ children }: { children?: ReactNode }) => (
              <div className={documentLayout}>
                {/* Keep the Static Renderer's keys when wrapping its opaque children. */}
                {/* oxlint-disable-next-line react/no-react-children */}
                {Children.map(children, (child, index): ReactNode => {
                  if (hidden.has(index)) {
                    // Keeps block positions for the Inspector outline.
                    return <div hidden />;
                  }
                  return contribution && attributed.has(index) ? (
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {formatOrigin(contribution.origin)}
                      </p>
                      {child}
                    </div>
                  ) : (
                    child
                  );
                })}
              </div>
            ),
          },
        }
      : { ...contentMapping, nodeMapping };
  return renderJSONContentToReactElement<ContentMark, ContentNode>(mapping)({
    content: document.doc,
  });
};

export const DetailContent = (props: {
  document: ContentDocument;
  contribution?: ItemDetail["agentContributions"];
  agentDates?: AgentFileDates;
  // Top-level file blocks shown elsewhere on the page.
  hiddenFiles?: ReadonlySet<string>;
  renderText?: (node: Extract<ContentNode, { type: "text" }>) => ReactNode;
}) => {
  const { document, hiddenFiles, contribution, agentDates } = props;
  const origins = useMemo(
    () => fileOrigins(document, contribution, agentDates),
    [document, contribution, agentDates]
  );
  const codeFiles = useMemo(
    () =>
      new Map(
        [...codeBlockFiles(document)].filter(
          ([, file]) => hiddenFiles?.has(file.assetId) === true
        )
      ),
    [document, hiddenFiles]
  );
  return (
    <FileOriginContext value={origins}>
      <CodeFileContext value={codeFiles}>
        {renderContent(props)}
      </CodeFileContext>
    </FileOriginContext>
  );
};
