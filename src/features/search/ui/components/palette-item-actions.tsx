import { noop, useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, CopyIcon, MaximizeIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { isTextMediaType } from "@/features/assets/public";
import {
  assetNodes,
  copyOriginal,
  DetailContent,
  DownloadContent,
  originalText,
  quickCopyBlocks,
  TemplateFillForm,
  templateTitle,
  useOriginalFileText,
} from "@/features/items/public";
import type { ItemDetail } from "@/features/items/schemas";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

import {
  PaletteCodePreview,
  PaletteHeading,
  PaletteImagePreview,
  paletteFooterClass,
  palettePreviewClass,
} from "./palette-item-preview";

type TextAction =
  | { type: "copy"; label: string; value?: string; hint?: string }
  | { type: "fill"; label: string; blockIndex: number | null };

const TextActionButton = ({
  action,
  primary,
  onCopy,
  onFillTemplate,
}: {
  action: TextAction;
  primary: boolean;
  onCopy: (label: string, value: string) => void;
  onFillTemplate: (blockIndex: number | null) => void;
}) => (
  <Button
    size="lg"
    variant={primary ? "default" : "outline"}
    disabled={action.type === "copy" && action.value === undefined}
    focusableWhenDisabled
    onClick={() => {
      if (action.type === "fill") {
        onFillTemplate(action.blockIndex);
      } else if (action.value !== undefined) {
        onCopy(action.label, action.value);
      }
    }}
  >
    {action.type === "copy" && <CopyIcon aria-hidden="true" />}
    {action.label}
  </Button>
);

const textActions = (
  blocks: ReturnType<typeof quickCopyBlocks>,
  templates: ItemDetail["templates"],
  loading: boolean,
  fileText: string | undefined
) => {
  const actions: TextAction[] = loading
    ? [{ type: "copy", label: "Copy" }]
    : [
        ...(templates ?? []).map(({ blockIndex }, index, all) => ({
          type: "fill" as const,
          blockIndex,
          label: templateTitle(index, all.length),
        })),
        ...blocks.map(({ kind, label, text }) => ({
          type: "copy" as const,
          label: `Copy ${label}`,
          value: text,
          // A text's label already quotes its first words.
          hint: kind === "code" ? text.trim().split("\n", 1)[0] : undefined,
        })),
      ];
  if (actions.length === 0 && fileText !== undefined) {
    actions.push({
      type: "copy",
      label: "Copy code",
      value: fileText,
    });
  }
  return actions;
};

const CopyFailure = ({ label, value }: { label: string; value: string }) => (
  <>
    <p role="alert">
      Copy failed. Try again or select the original text to copy manually.
    </p>
    <Textarea
      aria-label={
        label === "Copy text" ? "Original text" : `Original ${label.slice(5)}`
      }
      readOnly
      value={value}
    />
  </>
);

const ItemPreview = ({
  state,
  retry,
  templateOpen,
  children,
}: {
  state: "ready" | "pending" | "error";
  retry: () => void;
  templateOpen: boolean;
  children: ReactNode;
}): ReactNode => {
  if (state === "error") {
    return (
      <RetryAlert message="Unable to load Content actions." onRetry={retry} />
    );
  }
  if (state === "pending") {
    return (
      <>
        <output className="sr-only">Loading Content actions…</output>
        <Skeleton className="h-4 w-20" aria-hidden="true" />
        <Skeleton className="h-6 w-4/5" aria-hidden="true" />
        <Skeleton className="h-3 w-2/3" aria-hidden="true" />
      </>
    );
  }
  if (templateOpen) {
    return <p role="alert">This template is no longer available.</p>;
  }
  return children;
};

type Asset = ReturnType<typeof assetNodes>[number];

const FileContentPreview = ({
  file,
  files,
  originalFile,
  query,
}: {
  file: Asset | undefined;
  files: Asset[];
  originalFile: ReturnType<typeof useOriginalFileText>;
  query: string;
}) => {
  if (file && isTextMediaType(file.attrs.mediaType)) {
    if (originalFile.isPending) {
      return <Skeleton className="h-32 w-full" aria-label="Loading file" />;
    }
    if (originalFile.isError) {
      return (
        <RetryAlert
          message="Unable to load this file as text."
          onRetry={() => {
            originalFile.refetch().catch(noop);
          }}
        />
      );
    }
    return (
      <PaletteCodePreview
        caption="Original file"
        filename={file.attrs.relativePath ?? file.attrs.filename}
        text={originalFile.data}
        language={file.attrs.filename.split(".").at(-1) ?? ""}
        query={query}
      />
    );
  }
  return (
    files.length > 0 && (
      <div className="space-y-1">
        <p className="text-subtle-foreground">Files</p>
        <ul className="space-y-1">
          {files.map(({ attrs }, index) => (
            <li
              key={`${attrs.assetId}:${index}`}
              className="font-mono wrap-anywhere"
            >
              {attrs.relativePath ?? attrs.filename}
            </li>
          ))}
        </ul>
      </div>
    )
  );
};

const ContentPreview = ({
  item,
  blocks,
  query,
  file,
  files,
  originalFile,
}: {
  item: ItemDetail;
  blocks: ReturnType<typeof quickCopyBlocks>;
  query: string;
  file: Asset | undefined;
  files: Asset[];
  originalFile: ReturnType<typeof useOriginalFileText>;
}) => {
  const image = assetNodes(item.content).find(({ type }) => type === "image");
  const code = item.content.doc.content.find(
    (node) => node.type === "codeBlock"
  );
  const steps =
    item.itemType === "Recipe"
      ? item.content.doc.content.find((node) => node.type === "orderedList")
      : undefined;
  const richText =
    code === undefined &&
    files.length === 0 &&
    image === undefined &&
    item.content.doc.content.some(({ type }) => type !== "paragraph");
  const texts = steps ? [] : blocks.filter(({ kind }) => kind === "text");
  const stepOccurrences = new Map<string, number>();
  return (
    <>
      {image && (
        <PaletteImagePreview
          image={image.attrs}
          source={
            item.sources.find(({ url }) => url !== null)?.url ?? undefined
          }
        />
      )}
      {steps && (
        <div className="space-y-0.5">
          <p className="text-subtle-foreground">Steps</p>
          <ol className="list-decimal space-y-0.5 pl-5">
            {steps.content?.map((step) => {
              const text = originalText(step);
              const occurrence = (stepOccurrences.get(text) ?? 0) + 1;
              stepOccurrences.set(text, occurrence);
              return <li key={`${occurrence}:${text}`}>{text}</li>;
            })}
          </ol>
        </div>
      )}
      {texts.map(({ index, text }) => (
        <div key={index} className="space-y-1">
          <p className="text-subtle-foreground">Text to copy</p>
          <section
            aria-label="Text to copy"
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- The preview scrolls independently and must be reachable by keyboard.
            tabIndex={0}
            className="max-h-46 overflow-y-auto rounded-md border border-border-raised bg-card px-3.5 py-3.5 text-body wrap-anywhere whitespace-pre-wrap focus-visible:focus-ring"
          >
            {richText ? (
              <div className="[&_:is(h1,h2,h3)+*]:mt-0 [&_:is(h1,h2,h3,h4,h5,h6)]:text-title [&_li_p]:mt-0 [&_p]:leading-body [&_ul]:space-y-1 [&_ul]:leading-body [&>div]:gap-3">
                <DetailContent document={item.content} />
              </div>
            ) : (
              text
            )}
          </section>
        </div>
      ))}
      {code && (
        <PaletteCodePreview
          caption="Code preview"
          text={originalText(code)}
          filename={code.attrs?.filename ?? undefined}
          language={code.attrs?.language ?? ""}
          query={query}
        />
      )}
      <FileContentPreview
        file={file}
        files={files}
        originalFile={originalFile}
        query={query}
      />
    </>
  );
};

export interface ImageTarget {
  assetId: string;
  filename: string;
}

// More blocks than fit the footer go into a menu, so Open Item stays in view.
const inlineActions = 2;

const MoreTextActions = ({
  actions,
  onCopy,
  onFillTemplate,
}: {
  actions: TextAction[];
  onCopy: (label: string, value: string) => void;
  onFillTemplate: (index: number | null) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          variant="outline"
          size="lg"
          className="shrink-0"
          aria-label="More actions"
        />
      }
    >
      More
      <ChevronDown aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" side="top" className="max-h-72 w-72">
      {actions.map((action, index) => (
        <DropdownMenuItem
          // Two blocks can open with the same words.
          key={`${index}:${action.label}`}
          className="flex-col items-start gap-0 py-1.5"
          onClick={() => {
            if (action.type === "fill") {
              onFillTemplate(action.blockIndex);
            } else if (action.value !== undefined) {
              onCopy(action.label, action.value);
            }
          }}
        >
          {action.label}
          {action.type === "copy" && action.hint !== undefined && (
            <span className="max-w-full truncate text-caption text-muted-foreground">
              {action.hint}
            </span>
          )}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);

const PaletteActionFooter = ({
  recipe,
  actions,
  assets,
  onCopy,
  onFillTemplate,
  onOpenImage,
  onOpenItem,
}: {
  recipe: boolean;
  actions: TextAction[];
  assets: Asset[];
  onCopy: (label: string, value: string) => void;
  onFillTemplate: (index: number | null) => void;
  onOpenImage: (target: ImageTarget) => void;
  onOpenItem: () => void;
}) => (
  <div className={paletteFooterClass}>
    {(actions.length > inlineActions ? actions.slice(0, 1) : actions).map(
      (action, position) => (
        <TextActionButton
          // Keep the first button focused when its Content loads.
          key={position}
          action={action}
          primary={position === 0 && !recipe}
          onCopy={onCopy}
          onFillTemplate={onFillTemplate}
        />
      )
    )}
    {actions.length > inlineActions && (
      <MoreTextActions
        actions={actions.slice(1)}
        onCopy={onCopy}
        onFillTemplate={onFillTemplate}
      />
    )}
    {assets.map(({ type, attrs }, index) => {
      const { assetId, filename, relativePath } = attrs;
      const label = relativePath ?? filename;
      return (
        <div key={`${assetId}:${index}`} className="flex shrink-0 gap-2">
          {type === "image" && (
            <Button
              variant={
                actions.length === 0 && index === 0 ? "default" : "outline"
              }
              size="lg"
              aria-label={`Open image: ${label}`}
              onClick={() => {
                onOpenImage({ assetId, filename });
              }}
            >
              <MaximizeIcon aria-hidden="true" />
              Open image
            </Button>
          )}
          <DownloadContent
            assetId={assetId}
            filename={filename}
            label={`${type}: ${label}`}
            size="lg"
            text="Download"
          />
        </div>
      );
    })}
    <Button
      variant={
        (actions.length > 0 || assets.length > 0) && !recipe
          ? "outline"
          : "default"
      }
      size="lg"
      // Stays in view when several files make the row scroll.
      className={cn(
        "sticky right-0 z-10 shadow-[-12px_0_12px_var(--popover)]",
        (actions.length > 0 || assets.length > 0) && !recipe && "bg-popover"
      )}
      onClick={onOpenItem}
    >
      Open Item
    </Button>
  </div>
);

const usePaletteItem = (
  itemId: string,
  blockIndex: number | null | undefined
) => {
  const options = rpcQuery.items.detail.queryOptions({
    input: { id: itemId },
    retry: false,
  });
  const result = useQuery(options);
  const invalidated = useIsInvalidated(options.queryKey);
  const loading =
    result.isPending || (invalidated && result.fetchStatus !== "idle");
  const item = loading || result.isError ? undefined : result.data;
  const usable = item?.lifecycle === "active" && item.validity !== "deprecated";
  const assets = usable ? assetNodes(item.content) : [];
  const files = assets.filter(({ type }) => type === "file");
  const file = files.length === 1 ? files[0] : undefined;
  const textFile = file !== undefined && isTextMediaType(file.attrs.mediaType);
  const originalFile = useOriginalFileText(file?.attrs.assetId ?? "", textFile);
  const blocks = usable
    ? quickCopyBlocks(item.content, item.itemType === "Reusable Part")
    : [];
  const template = usable
    ? item.templates?.find((entry) => entry.blockIndex === blockIndex)
    : undefined;
  let state: "ready" | "pending" | "error" = "ready";
  if (result.isError) {
    state = "error";
  } else if (loading) {
    state = "pending";
  }
  return {
    result,
    state,
    item,
    contentItem: usable ? item : undefined,
    assets,
    files,
    file,
    textFile,
    originalFile,
    blocks,
    template,
  };
};

export const PaletteItemActions = ({
  itemId,
  paths,
  query,
  onCopied,
  blockIndex,
  onFillTemplate,
  onBack,
  onOpenImage,
  onOpenItem,
}: {
  itemId: string;
  paths: string[];
  query: string;
  onCopied: () => void;
  blockIndex?: number | null;
  onFillTemplate: (blockIndex: number | null) => void;
  onBack: () => void;
  onOpenImage: (image: ImageTarget) => void;
  onOpenItem: () => void;
}) => {
  const [failedCopy, setFailedCopy] = useState<{
    label: string;
    value: string;
  }>();
  const {
    result,
    state,
    item,
    contentItem,
    assets,
    files,
    file,
    textFile,
    originalFile,
    blocks,
    template,
  } = usePaletteItem(itemId, blockIndex);
  const templateOpen = blockIndex !== undefined;
  const heading = item && (
    <PaletteHeading
      item={item}
      paths={paths}
      query={query}
      template={templateOpen}
      fileText={textFile ? originalFile.data : undefined}
    />
  );
  const back = (
    <Button
      className="z-1 col-start-2 row-start-4 mr-5 w-20 self-center justify-self-end max-sm:hidden"
      variant="outline"
      size="lg"
      onClick={onBack}
    >
      <ChevronLeft aria-hidden="true" />
      Back
    </Button>
  );

  if (blockIndex !== undefined && template && item) {
    return (
      <TemplateFillForm
        key={item.revision}
        target={template}
        autoFocus
        onCopied={onCopied}
        palette={{
          header: heading,
          back,
          bodyClassName: palettePreviewClass,
          footerClassName:
            "col-start-2 row-start-4 flex items-center justify-end pr-[108px] max-sm:hidden",
        }}
      />
    );
  }

  const copy = async (label: string, value: string) => {
    try {
      await copyOriginal(value);
    } catch {
      setFailedCopy({ label, value });
      return;
    }
    onCopied();
  };
  const actions = textActions(
    blocks,
    contentItem?.templates,
    state === "pending",
    textFile ? originalFile.data : undefined
  );

  return (
    <>
      {templateOpen ? (
        back
      ) : (
        <PaletteActionFooter
          recipe={item?.itemType === "Recipe"}
          actions={actions}
          assets={assets}
          onCopy={(label, value) => {
            void copy(label, value);
          }}
          onFillTemplate={onFillTemplate}
          onOpenImage={onOpenImage}
          onOpenItem={onOpenItem}
        />
      )}
      <section
        aria-label="Content preview"
        className={cn(palettePreviewClass, "flex flex-col gap-2.5")}
      >
        <ItemPreview
          state={state}
          retry={() => {
            result.refetch().catch(noop);
          }}
          templateOpen={templateOpen}
        >
          {heading}
          {failedCopy ? (
            <CopyFailure {...failedCopy} />
          ) : (
            contentItem && (
              <ContentPreview
                item={contentItem}
                blocks={blocks}
                query={query}
                file={file}
                files={files}
                originalFile={originalFile}
              />
            )
          )}
        </ItemPreview>
      </section>
    </>
  );
};
