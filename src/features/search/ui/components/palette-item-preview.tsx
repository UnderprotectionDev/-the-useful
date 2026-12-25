import { Archive, Circle, CircleCheck, FileCode } from "lucide-react";

import {
  CodeBlock,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import {
  HighlightedCode,
  StancePill,
  ValidityIcon,
  assetNodes,
  originalText,
} from "@/features/items/public";
import { formatOrigin, validityLabels } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { searchPattern } from "@/lib/search-terms";
import { cn } from "@/lib/utils";

import { PalettePath } from "./palette-results";
import { SearchMark } from "./search-mark";

export const palettePreviewClass =
  "col-start-2 row-start-3 min-h-0 min-w-0 overflow-auto border-l border-border-raised px-5 py-4 text-body-sm leading-[18px] max-sm:hidden";
export const paletteFooterClass =
  "col-start-2 row-start-4 flex min-w-0 items-center gap-2 overflow-x-auto p-2 pr-5 before:ml-auto max-sm:hidden";

export const PaletteHeading = ({
  item,
  paths,
  query,
  template,
  fileText,
}: {
  item: ItemDetail;
  paths: string[];
  query: string;
  template: boolean;
  fileText?: string;
}) => (
  <>
    <header className="space-y-1">
      <p className="text-subtle-foreground">{item.itemType ?? "Item"}</p>
      <h3 className="text-title leading-6 font-semibold wrap-anywhere">
        <SearchMark text={item.title} query={query} />
      </h3>
      {!template && Boolean(item.description) && !query && (
        <p className="wrap-anywhere">{item.description}</p>
      )}
      {!template && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-muted-foreground">
          {item.stance !== "unspecified" && <StancePill stance={item.stance} />}
          <span className="inline-flex items-center gap-1.5">
            {item.maturity === "reviewed" ? (
              <CircleCheck aria-hidden="true" className="size-3" />
            ) : (
              <Circle aria-hidden="true" className="size-3" />
            )}
            {item.maturity === "reviewed" ? "Reviewed" : "Raw"}
          </span>
          {item.validity !== "unspecified" && (
            <span className="inline-flex items-center gap-1.5 [&_svg]:size-3">
              <ValidityIcon validity={item.validity} />
              {validityLabels[item.validity]}
            </span>
          )}
          {item.lifecycle === "archived" && (
            <span className="inline-flex items-center gap-1.5">
              <Archive aria-hidden="true" className="size-3" /> Archived
            </span>
          )}
          {item.origin !== "user" && <span>{formatOrigin(item.origin)}</span>}
        </div>
      )}
    </header>
    {!template && query && (
      <MatchedFields item={item} query={query} fileText={fileText} />
    )}
    {paths.length > 0 && (
      <div className="space-y-1">
        <p className="text-subtle-foreground">Collections · {paths.length}</p>
        {paths.map((path) => (
          <div key={path}>
            <PalettePath path={path} />
          </div>
        ))}
      </div>
    )}
  </>
);

const sourceText = (url: string) => {
  const parsed = URL.parse(url);
  return parsed
    ? `${parsed.hostname}${parsed.pathname === "/" ? "" : parsed.pathname}`
    : url;
};

const MatchedFields = ({
  item,
  query,
  fileText,
}: {
  item: ItemDetail;
  query: string;
  fileText?: string;
}) => {
  const files = assetNodes(item.content);
  const code = item.content.doc.content.filter(
    (node) => node.type === "codeBlock"
  );
  const pattern = searchPattern(query);
  const fields: [string, string[]][] = [
    ["Title", [item.title]],
    ["Description", item.description === null ? [] : [item.description]],
    [
      "Source",
      item.sources.flatMap(({ url }) =>
        url === null ? [] : [sourceText(url)]
      ),
    ],
    [
      "File name",
      [...files, ...code].flatMap(({ attrs }) =>
        typeof attrs?.filename === "string" ? [attrs.filename] : []
      ),
    ],
    ["Tag", item.tags.map((tag) => `#${tag}`)],
    [
      "Code",
      fileText?.slice(0, 16_384).split("\n") ??
        code.flatMap((node) => originalText(node).split("\n")),
    ],
  ];
  const matches = fields.flatMap(([field, values]) => {
    const value = values.find((entry) => pattern.test(entry));
    return value === undefined ? [] : [{ field, value }];
  });
  return (
    matches.length > 0 && (
      <div>
        <p className="mb-0.5 text-subtle-foreground">Matched in</p>
        <dl className="grid grid-cols-[minmax(5rem,7rem)_1fr] gap-x-2 text-body-sm">
          {matches.map(({ field, value }) => (
            <div key={field} className="contents">
              <dt className="text-subtle-foreground">{field}</dt>
              <dd
                className={cn(
                  "min-w-0 truncate text-muted-foreground",
                  field === "Code" && "font-mono"
                )}
              >
                <SearchMark text={value} query={query} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    )
  );
};

export const PaletteCodePreview = ({
  caption,
  filename,
  text,
  language,
  query,
}: {
  caption: string;
  filename?: string;
  text: string;
  language: string;
  query: string;
}) => {
  const lines = text.replace(/\n$/u, "").split("\n").length;
  const maxLines = caption === "Original file" ? 8 : 4;
  return (
    <div className="mt-auto space-y-1">
      <p className="text-subtle-foreground">{caption}</p>
      <CodeBlock>
        {filename !== undefined && (
          <CodeBlockHeader className="h-8 border-b border-border-raised px-3 pt-0">
            <CodeBlockTitle className="font-mono text-caption">
              <FileCode aria-hidden="true" />
              <SearchMark text={filename} query={query} />
            </CodeBlockTitle>
            <span className="ml-auto shrink-0 font-mono text-caption">
              {lines} {lines === 1 ? "line" : "lines"}
            </span>
          </CodeBlockHeader>
        )}
        <HighlightedCode
          preview
          lineNumbers
          maxLines={maxLines}
          text={text.slice(0, 16_384)}
          language={language}
          label={filename ?? caption}
          className="px-2 py-1.5 text-mono group-has-data-[slot=code-block-header]/code-block:pt-1.5"
        />
        {lines > maxLines && (
          <p className="border-t border-divider px-3 py-1 text-caption text-subtle-foreground">
            {lines - maxLines} more lines
          </p>
        )}
      </CodeBlock>
    </div>
  );
};

export const PaletteImagePreview = ({
  image,
  source,
}: {
  image: { assetId: string; filename: string; alt?: string | null };
  source?: string;
}) => (
  <figure className="mt-auto space-y-1">
    <figcaption className="text-subtle-foreground">Image</figcaption>
    <div className="overflow-hidden rounded-md bg-card">
      <img
        src={`/api/assets/${image.assetId}?view=thumbnail`}
        alt={image.alt ?? image.filename}
        className="h-[min(12.25rem,24dvh)] w-full object-contain"
      />
      {source !== undefined && (
        <div className="flex h-9 items-center truncate bg-sidebar px-3 font-mono text-body-sm">
          <span className="mr-3 font-sans text-subtle-foreground">Source</span>
          {sourceText(source)}
        </div>
      )}
    </div>
  </figure>
);
