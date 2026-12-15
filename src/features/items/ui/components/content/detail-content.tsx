import { renderJSONContentToReactElement } from "@tiptap/static-renderer/json/react";
import { ExternalLinkIcon, MaximizeIcon } from "lucide-react";
import { Children, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import {
  displayTextColor,
  highlightInk,
} from "@/features/items/content/formatting";
import type {
  ContentDocument,
  ContentMark,
  ContentNode,
} from "@/features/items/content/schema";
import { originalText } from "@/features/items/content/serialization";
import { formatOrigin } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";
import { cn } from "@/lib/utils";

import { CopyContent, DownloadContent } from "./detail-actions";
import { InspectImage } from "./inspect-image";

export const HighlightedCode = ({
  text,
  language,
  label,
  className,
}: {
  text: string;
  language: string;
  label: string;
  className?: string;
}) => {
  const lines = useHighlightedCode(text, language);
  return (
    <CodeBlockContent aria-label={label} className={className}>
      {lines.map((line, index) => (
        <CodeBlockLine key={index}>{line}</CodeBlockLine>
      ))}
    </CodeBlockContent>
  );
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
  return (
    <div className="space-y-2">
      <CodeBlock>
        <CodeBlockHeader>
          <CodeBlockTitle className="wrap-break-word whitespace-normal">
            {filename ?? `Code ${number}`}
          </CodeBlockTitle>
          {language !== undefined && language !== null && (
            <span>{language}</span>
          )}
          <CodeBlockActions>
            <CopyContent value={text} label={`Copy code ${number}`} />
          </CodeBlockActions>
        </CodeBlockHeader>
        <HighlightedCode
          text={text}
          language={language ?? ""}
          label={filename ?? `Code ${number}`}
        />
      </CodeBlock>
      {usage !== undefined && usage !== null && (
        <p className="text-sm wrap-break-word whitespace-pre-wrap">{usage}</p>
      )}
    </div>
  );
};

export const StoredImage = ({
  assetId,
  filename,
  alt,
}: {
  assetId: string;
  filename: string;
  alt?: string | null;
}) => {
  const [failed, setFailed] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  return failed ? (
    <p role="alert" className="rounded-md bg-muted p-4 text-sm">
      Preview unavailable. Download the original image to inspect it.
    </p>
  ) : (
    <div className="space-y-3">
      <img
        src={`/api/assets/${assetId}?view=inline`}
        alt={alt ?? filename}
        className="mx-auto max-h-[75vh] max-w-full rounded-xl object-contain"
        onError={() => {
          setFailed(true);
        }}
      />
      <Button
        variant="outline"
        aria-label={`Inspect image: ${filename}`}
        onClick={() => {
          setInspecting(true);
        }}
      >
        <MaximizeIcon aria-hidden="true" />
        Inspect image
      </Button>
      {inspecting && (
        <InspectImage
          assetId={assetId}
          filename={filename}
          onClose={() => {
            setInspecting(false);
          }}
        />
      )}
    </div>
  );
};

export const FileContent = ({
  node,
}: {
  node: Extract<ContentNode, { type: "image" | "file" }>;
}) => (
  <div className="space-y-3 rounded-md border p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 space-y-1">
        <p className="font-medium wrap-break-word">{node.attrs.filename}</p>
        {node.attrs.relativePath !== undefined &&
          node.attrs.relativePath !== null && (
            <p className="text-sm wrap-break-word text-muted-foreground">
              {node.attrs.relativePath}
            </p>
          )}
        <p className="text-xs text-muted-foreground">
          {node.type === "image" ? "Stored image" : "Stored file"} ·{" "}
          {node.attrs.mediaType}
        </p>
      </div>
      <DownloadContent
        assetId={node.attrs.assetId}
        filename={node.attrs.filename}
      />
    </div>
    {node.type === "image" && (
      <StoredImage
        key={node.attrs.assetId}
        assetId={node.attrs.assetId}
        filename={node.attrs.filename}
        alt={node.attrs.alt}
      />
    )}
  </div>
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
  1: "text-3xl",
  2: "text-2xl",
  3: "text-xl",
  4: "text-lg",
  5: "text-base",
  6: "text-sm",
};

const contentMapping: Parameters<
  typeof renderJSONContentToReactElement<ContentMark, ContentNode>
>[0] = {
  nodeMapping: {
    doc: ({ children }) => <div className="space-y-4">{children}</div>,
    text: ({ node }) => (node.type === "text" ? node.text : null),
    hardBreak: () => <br />,
    horizontalRule: () => <hr className="my-4 border-t" />,
    paragraph: ({ node, parent, children }) => {
      const plain =
        node.type === "paragraph" &&
        parent?.type === "doc" &&
        node.content !== undefined &&
        node.content.length > 0 &&
        node.content.every(
          (child) => child.type === "text" && (child.marks?.length ?? 0) === 0
        );
      const paragraph = (
        <p
          className={cn(
            "wrap-break-word whitespace-pre-wrap",
            node.type === "paragraph" &&
              textAlignment[node.attrs?.textAlign ?? "left"]
          )}
        >
          {children}
        </p>
      );
      if (!plain) {
        return paragraph;
      }
      const number = blockNumber(node, parent);
      return (
        <div className="space-y-3 rounded-md border p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Text {number}</p>
            <CopyContent
              value={originalText(node)}
              label={`Copy text ${number}`}
            />
          </div>
          {paragraph}
        </div>
      );
    },
    heading: ({ node, children }) => {
      if (node.type !== "heading") {
        return null;
      }
      const Heading = `h${node.attrs.level}` as const;
      return (
        <Heading
          className={cn(
            "font-semibold wrap-break-word",
            headingSize[node.attrs.level],
            textAlignment[node.attrs.textAlign ?? "left"]
          )}
        >
          {children}
        </Heading>
      );
    },
    blockquote: ({ children }) => (
      <blockquote className="space-y-2 border-l-2 pl-4 text-muted-foreground">
        {children}
      </blockquote>
    ),
    bulletList: ({ children }) => (
      <ul className="list-disc space-y-1 pl-6">{children}</ul>
    ),
    orderedList: ({ node, children }) =>
      node.type === "orderedList" ? (
        <ol
          start={node.attrs?.start}
          type={node.attrs?.type ?? undefined}
          className={cn("space-y-1 pl-6", listStyles[node.attrs?.type ?? "1"])}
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
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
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
            "border p-2",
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
            "border bg-muted p-2",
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
        <div className="space-y-2 rounded-md border p-4">
          <p className="text-sm text-muted-foreground">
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
      <code className="rounded bg-muted px-1 font-mono text-sm">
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
export const DetailContent = ({
  document,
  contribution,
}: {
  document: ContentDocument;
  contribution?: ItemDetail["agentContributions"];
}): ReactNode => {
  const mapping =
    contribution && contribution.contentBlocks.length > 0
      ? {
          ...contentMapping,
          nodeMapping: {
            ...contentMapping.nodeMapping,
            doc: ({ children }: { children?: ReactNode }) => (
              <div className="space-y-4">
                {/* Keep the Static Renderer's keys when wrapping its opaque children. */}
                {/* oxlint-disable-next-line react/no-react-children */}
                {Children.map(children, (child, index): ReactNode =>
                  contribution.contentBlocks.includes(index) ? (
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {formatOrigin(contribution.origin)}
                      </p>
                      {child}
                    </div>
                  ) : (
                    child
                  )
                )}
              </div>
            ),
          },
        }
      : contentMapping;
  return renderJSONContentToReactElement(mapping)({ content: document.doc });
};
