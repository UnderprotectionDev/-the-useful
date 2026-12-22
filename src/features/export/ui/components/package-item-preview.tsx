import { useQuery } from "@tanstack/react-query";
import { FileIcon, FileText, Image, Link } from "lucide-react";
import { useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { packageFiles } from "@/features/export/package-files";
import type { PackageFile } from "@/features/export/package-files";
import type { PackageCopy } from "@/features/export/package-tree";
import {
  staticMarkup,
  staticMarkupPage,
} from "@/features/export/static-markup";
import { HighlightedCode, useOriginalFileText } from "@/features/items/public";
import type { ItemDetail } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

const textLimit = 16_384;
// The title row names this many other folders; the tree marks the rest.
const namedCopies = 2;

const badgeTone = (extension: string) => {
  if (/^[cm]?[jt]sx?$/u.test(extension)) {
    return "bg-info/14 text-info";
  }
  return ["", "md", "markdown", "txt"].includes(extension)
    ? "bg-accent text-muted-foreground"
    : "bg-syntax-keyword/14 text-syntax-keyword";
};

const ExtensionBadge = ({ extension }: { extension: string }) =>
  extension === "" ? null : (
    <span
      className={cn(
        "flex h-[18px] shrink-0 items-center rounded-xs px-1.5 font-mono text-[10px] leading-3 font-semibold uppercase",
        badgeTone(extension)
      )}
    >
      {extension}
    </span>
  );

const FileKindIcon = ({ file }: { file: PackageFile }) => {
  const className = "size-4 shrink-0 stroke-[1.6] text-muted-foreground";
  if (file.kind === "image") {
    return <Image aria-hidden="true" className={className} />;
  }
  return ["md", "txt"].includes(file.extension) ? (
    <FileText aria-hidden="true" className={className} />
  ) : (
    <FileIcon aria-hidden="true" className={className} />
  );
};

const FileTextPane = ({ file }: { file: PackageFile }) => {
  const stored = useOriginalFileText(
    file.assetId ?? "",
    file.text === undefined && file.assetId !== undefined
  );
  const text = file.text ?? stored.data;
  return (
    <section
      aria-label={file.name}
      className="flex h-70 min-w-0 flex-col bg-code md:w-103 md:shrink-0"
    >
      <header className="flex h-8 shrink-0 items-center justify-between gap-3 border-b border-divider pr-3 pl-5">
        <h4 className="truncate font-mono text-[12px] leading-4 text-muted-foreground">
          {file.name}
        </h4>
        <ExtensionBadge extension={file.extension} />
      </header>
      {text !== undefined && (
        <HighlightedCode
          text={text.slice(0, textLimit)}
          language={file.extension}
          label={file.name}
          wrap={file.extension === "md"}
          className="max-h-none min-h-0 flex-1 rounded-none border-0 bg-transparent p-5 font-mono text-[15px] leading-[26px] tracking-[-0.01em] text-code-foreground focus-visible:focus-ring focus-visible:-outline-offset-2 [&_*]:leading-[26px]"
        />
      )}
      {text === undefined && stored.isError && (
        <div className="p-5 text-body-sm">
          <RetryAlert
            message="Unable to load this file as text."
            pending={stored.isFetching}
            onRetry={() => {
              void stored.refetch();
            }}
          />
        </div>
      )}
      {text === undefined && !stored.isError && (
        <output className="p-5 text-body-sm text-muted-foreground">
          Loading file…
        </output>
      )}
    </section>
  );
};

// The Item's markup as it looks, drawn without running any of its code.
const MarkupFrame = ({
  markup,
  css,
  title,
}: {
  markup: string;
  css?: PackageFile;
  title: string;
}) => {
  const stored = useOriginalFileText(
    css?.assetId ?? "",
    css?.text === undefined && css?.assetId !== undefined
  );
  return stored.isLoading ? null : (
    <iframe
      title={title}
      sandbox=""
      tabIndex={-1}
      srcDoc={staticMarkupPage(markup, css?.text ?? stored.data ?? "")}
      className="pointer-events-none size-full"
    />
  );
};

const Preview = ({
  image,
  markup,
  css,
  detail,
}: {
  image?: PackageFile;
  markup: string | null;
  css?: PackageFile;
  detail: ItemDetail;
}) => {
  const [failedId, setFailedId] = useState<string>();
  const hasImage = image !== undefined && image.assetId !== failedId;
  const summary = detail.description ?? detail.usage;
  return (
    <figure className="flex min-h-0 flex-1 flex-col bg-card px-4 py-3">
      <figcaption className="text-[12px] leading-4 text-muted-foreground">
        Preview
      </figcaption>
      <div
        className={cn(
          "flex min-h-0 flex-1 items-center justify-center",
          image === undefined ? "pb-4" : "pt-2"
        )}
      >
        {hasImage && (
          <img
            alt={image.name}
            src={`/api/assets/${image.assetId}?view=thumbnail`}
            className="max-h-full max-w-full rounded-xs object-contain"
            onError={() => {
              setFailedId(image.assetId);
            }}
          />
        )}
        {image !== undefined && !hasImage && (
          <p className="text-body-sm text-muted-foreground">
            Preview unavailable
          </p>
        )}
        {image === undefined && markup !== null && (
          <MarkupFrame
            markup={markup}
            css={css}
            title={`Preview of ${detail.title}`}
          />
        )}
        {image === undefined && markup === null && (
          <p
            className={cn(
              "text-center text-balance wrap-anywhere",
              summary === null || summary === ""
                ? "line-clamp-3 text-h2 font-semibold"
                : "line-clamp-5 text-body text-muted-foreground"
            )}
          >
            {summary === null || summary === "" ? detail.title : summary}
          </p>
        )}
      </div>
    </figure>
  );
};

const FileRows = ({
  files,
  onOpen,
}: {
  files: PackageFile[];
  onOpen: (file: PackageFile) => void;
}) => (
  <ul
    aria-label="Other files"
    // Two rows as drawn; more scroll with the third row showing.
    className="max-h-[110px] shrink-0 overflow-y-auto"
  >
    {files.map((file) => {
      const row = (
        <>
          <FileKindIcon file={file} />
          <span className="min-w-0 flex-1 truncate text-left font-mono text-body-sm leading-5">
            {file.name}
          </span>
          <ExtensionBadge extension={file.extension} />
        </>
      );
      const className =
        "flex h-11 w-full items-center gap-2.5 border-t border-divider bg-background px-4";
      return (
        <li key={file.key}>
          {file.kind === "other" ? (
            <div className={className}>{row}</div>
          ) : (
            <button
              type="button"
              className={cn(
                className,
                "outline-none hover:bg-accent focus-visible:focus-ring focus-visible:-outline-offset-2"
              )}
              onClick={() => {
                onOpen(file);
              }}
            >
              {row}
            </button>
          )}
        </li>
      );
    })}
  </ul>
);

const FileSpread = ({ detail }: { detail: ItemDetail }) => {
  const [textKey, setTextKey] = useState<string>();
  const [imageKey, setImageKey] = useState<string>();
  const files = packageFiles(detail);
  const texts = files.filter(({ kind }) => kind === "text");
  const images = files.filter(({ kind }) => kind === "image");
  const text = texts.find(({ key }) => key === textKey) ?? texts[0];
  const image = images.find(({ key }) => key === imageKey) ?? images[0];
  const others = files.filter((file) => file !== text);
  const [markup = null] = texts.flatMap((file) => staticMarkup(file) ?? []);
  return (
    <div className="flex shrink-0 flex-col overflow-hidden rounded-md ring-1 ring-border md:h-70 md:flex-row">
      {text && <FileTextPane key={text.key} file={text} />}
      <div className="flex h-70 min-w-0 flex-1 flex-col border-divider max-md:border-t md:border-l">
        <Preview
          image={image}
          markup={markup}
          css={texts.find(({ extension }) => extension === "css")}
          detail={detail}
        />
        {others.length > 0 && (
          <FileRows
            files={others}
            onOpen={(file) => {
              if (file.kind === "image") {
                setImageKey(file.key);
              } else {
                setTextKey(file.key);
              }
            }}
          />
        )}
      </div>
    </div>
  );
};

export const PackageItemPreview = ({
  copy,
  path,
  others,
  onInspect,
}: {
  copy: PackageCopy;
  path: string;
  // The other folders that hold a copy of this Item.
  others: PackageCopy[];
  onInspect: (value: string) => void;
}) => {
  const { item } = copy;
  const detail = useQuery(
    rpcQuery.items.detail.queryOptions({ input: { id: item.id } })
  );
  return (
    <section aria-label="Item preview" className="shrink-0">
      <header className="min-h-17 space-y-1">
        <p className="text-body-sm leading-5 wrap-anywhere text-muted-foreground">
          {path}
        </p>
        <div className="flex flex-wrap items-baseline gap-x-4">
          <h3 className="line-clamp-2 min-w-0 text-[28px] leading-9 font-semibold tracking-[-0.01em] wrap-anywhere">
            {item.title}
          </h3>
          {others.length > 0 && (
            <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-body-sm leading-5">
              <Link
                aria-hidden="true"
                className="size-3 shrink-0 stroke-[2.2] text-muted-foreground"
              />
              {others.slice(0, namedCopies).map(({ value, folder }, index) => (
                <span key={value}>
                  <button
                    type="button"
                    className="rounded-xs wrap-anywhere underline decoration-border-raised underline-offset-3 outline-none hover:decoration-foreground focus-visible:focus-ring"
                    onClick={() => {
                      onInspect(value);
                    }}
                  >
                    {index === 0 && "Also in "}
                    {folder.name}
                  </button>
                  {index < Math.min(others.length, namedCopies) - 1 && ","}
                </span>
              ))}
              {others.length > namedCopies && (
                <span>and {others.length - namedCopies} more</span>
              )}
            </p>
          )}
        </div>
      </header>
      <div className="pt-3">
        {detail.data && <FileSpread key={item.id} detail={detail.data} />}
        {detail.isPending && (
          <>
            <output className="sr-only">Loading Item preview…</output>
            <Skeleton className="h-70 w-full rounded-md" />
          </>
        )}
        {detail.isError && !detail.data && (
          <div className="flex h-70 items-center justify-center rounded-md border border-border">
            <RetryAlert
              message="Unable to load the Item preview."
              pending={detail.isFetching}
              onRetry={() => {
                void detail.refetch();
              }}
            />
          </div>
        )}
      </div>
      {others.length > 0 && (
        <p className="flex items-start gap-2 pt-5 text-body-sm leading-5 text-muted-foreground">
          <Link aria-hidden="true" className="size-3.5 shrink-0" />
          {others.length === 1 ? "Both" : `All ${others.length + 1}`} copies
          share one Item ID in the package index.
        </p>
      )}
    </section>
  );
};
