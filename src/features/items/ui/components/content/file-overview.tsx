import { assetPath } from "@/features/items/content/serialization";
import type { ItemDetail } from "@/features/items/schemas";

import { formatBytes } from "./detail-files";
import { FilePreview, UsageFile } from "./file-preview";
import { fileKey, StoredFileIcon } from "./file-tree";
import type { StoredFile } from "./file-tree";
import { StoredImage } from "./stored-image";

export const commonFileFolder = (files: StoredFile[]) => {
  const [first] = files;
  const root = first && assetPath(first.attrs).split("/")[0];
  return root !== undefined &&
    root !== "" &&
    files.every((file) => assetPath(file.attrs).startsWith(`${root}/`))
    ? root
    : undefined;
};

export const resolveStoredFileLink = (
  files: StoredFile[],
  file: StoredFile,
  href: string
): StoredFile | null => {
  if (/^(?:[a-z][a-z0-9+.-]*:|[/#?])/iu.test(href) || href.includes("\\")) {
    return null;
  }
  const base = new URL(
    assetPath(file.attrs).split("/").map(encodeURIComponent).join("/"),
    "https://stored-file.invalid/"
  );
  const target = new URL(href, base);
  let path: string;
  try {
    path = decodeURIComponent(target.pathname.slice(1));
  } catch {
    return null;
  }
  const matches = files.filter((entry) => assetPath(entry.attrs) === path);
  return matches.length === 1 ? (matches[0] ?? null) : null;
};

export const FileRecordHeader = ({ detail }: { detail: ItemDetail }) => (
  <header className="w-full space-y-3">
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h1
        tabIndex={-1}
        className="text-h1 font-bold wrap-anywhere outline-none"
      >
        {detail.title}
      </h1>
      <ul
        aria-label="Item status"
        className="flex flex-wrap gap-1 text-label text-muted-foreground"
      >
        {detail.skill ? (
          <>
            <li>
              Skill<span className="sr-only"> (Reusable Part)</span>
            </li>
            <li>· {detail.maturity === "raw" ? "Raw" : "Reviewed"}</li>
            {detail.skill.version !== undefined && (
              <li>· v{detail.skill.version}</li>
            )}
          </>
        ) : (
          detail.itemType && <li>{detail.itemType}</li>
        )}
      </ul>
    </div>
    {detail.description !== null && detail.description !== "" && (
      <p className="max-w-[640px] text-body/[24px] wrap-anywhere whitespace-pre-wrap text-muted-foreground">
        {detail.description}
      </p>
    )}
  </header>
);

const overviewFiles = 20;

export const FileOverview = ({
  detail,
  files,
  filesOnly,
  previews,
  root,
  onSelect,
  onOpenLink,
}: {
  detail: ItemDetail;
  files: StoredFile[];
  // The Item holds files and nothing else.
  filesOnly: boolean;
  previews: StoredFile[];
  root?: string;
  onSelect: (key: string) => void;
  onOpenLink: (file: StoredFile, href: string) => (() => void) | undefined;
}) => {
  const entry = files.find(
    (file) => file.attrs.assetId === detail.skill?.entryAssetId
  );
  if (entry) {
    const usage = detail.usage ?? detail.skill?.usage;
    return (
      <>
        {usage !== undefined && usage !== "" && (
          <section aria-label="When to use" className="w-full space-y-4">
            <h2 className="text-h2 font-bold">When to use</h2>
            <p className="max-w-[640px] text-body/[26px] wrap-anywhere whitespace-pre-wrap">
              {usage}
            </p>
          </section>
        )}
        <FilePreview
          key={fileKey(entry)}
          file={entry}
          root={root}
          embedded
          onOpenLink={(href) => onOpenLink(entry, href)}
        />
      </>
    );
  }
  const example =
    detail.itemType === "Reusable Part"
      ? files.find(
          (file) =>
            file.type === "file" &&
            /(?:^|\/)examples\/usage\.(?:[cm]?[jt]sx?)$/iu.test(
              assetPath(file.attrs)
            )
        )
      : undefined;
  // A folder without a picture or an example opens on its README, else on its
  // files.
  const plain = filesOnly && previews.length === 0 && example === undefined;
  const readme = plain
    ? files.find((file) =>
        /^(?:[^/]+\/)?readme\.(?:md|txt)$/iu.test(assetPath(file.attrs))
      )
    : undefined;
  if (plain && !readme && files.length > 1) {
    return (
      <section aria-label="Files" className="w-full">
        <ul className="divide-y divide-divider border-y border-divider">
          {files.slice(0, overviewFiles).map((file) => (
            <li key={fileKey(file)}>
              <button
                type="button"
                className="flex w-full items-center gap-2.5 px-1 py-2.5 text-left hover:bg-highlight focus-visible:focus-ring"
                onClick={() => {
                  onSelect(fileKey(file));
                }}
              >
                <StoredFileIcon file={file} />
                <span className="min-w-0 flex-1 font-mono text-body-sm wrap-anywhere">
                  {assetPath(file.attrs)}
                </span>
                <span className="shrink-0 text-caption text-subtle-foreground">
                  {formatBytes(file.attrs.size)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {files.length > overviewFiles && (
          <p className="pt-2.5 text-body-sm text-muted-foreground">
            {files.length - overviewFiles} more under Stored files
          </p>
        )}
      </section>
    );
  }
  if (readme) {
    return (
      <FilePreview
        key={fileKey(readme)}
        file={readme}
        root={root}
        embedded
        onOpenLink={(href) => onOpenLink(readme, href)}
      />
    );
  }
  return (
    <>
      {previews.length > 0 && (
        <section
          aria-label="Stored preview"
          className="flex w-full flex-col gap-8"
        >
          {previews.map((file) => {
            const { assetId, filename, alt, mediaType, size } = file.attrs;
            return (
              <StoredImage
                key={fileKey(file)}
                assetId={assetId}
                filename={filename}
                alt={alt}
                presentation="cover"
                captionDetails={`${mediaType.split("/").at(-1)?.toUpperCase()} · ${formatBytes(size)}`}
                caption={
                  <>
                    {mediaType === "image/gif" ? "Stored GIF" : "Stored image"}{" "}
                    ·{" "}
                    <button
                      type="button"
                      className="text-link underline underline-offset-2 focus-visible:focus-ring"
                      onClick={() => {
                        onSelect(fileKey(file));
                      }}
                    >
                      {filename}
                    </button>
                  </>
                }
              />
            );
          })}
        </section>
      )}
      {example !== undefined && (
        <UsageFile
          file={example}
          root={root}
          compact={previews.length > 0}
          onOpen={() => {
            onSelect(fileKey(example));
          }}
        />
      )}
    </>
  );
};
