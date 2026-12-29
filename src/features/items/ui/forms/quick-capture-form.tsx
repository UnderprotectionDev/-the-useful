import { isDefinedError } from "@orpc/client";
import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { LinkIcon, XIcon } from "lucide-react";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import type {
  ClipboardEvent,
  ComponentProps,
  ReactNode,
  RefObject,
} from "react";

import { keepPageFocus } from "@/components/layout/route-focus";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { CollectionSummary } from "@/features/collections/schemas";
import { captureRequest } from "@/features/items/capture-request";
import type { ContentDocument } from "@/features/items/content/schema";
import { assetReferences } from "@/features/items/content/serialization";
import { useCaptureFileImport } from "@/features/items/hooks/use-capture-file-import";
import { useLinkPreview } from "@/features/items/hooks/use-link-preview";
import type { LinkPreview } from "@/features/items/hooks/use-link-preview";
import type {
  CapturedItem,
  DocumentCapture,
  ItemDetail,
} from "@/features/items/schemas";
import {
  CaptureDestination,
  MiniTile,
} from "@/features/items/ui/components/capture-destination";
import {
  CaptureDetails,
  InlineItemTypeSelect,
} from "@/features/items/ui/components/capture-details";
import {
  CaptureGrowLine,
  CaptureKindBar,
  CaptureTitle,
} from "@/features/items/ui/components/capture-document";
import {
  CaptureFileImport,
  ImportPreview,
} from "@/features/items/ui/components/capture-file-import";
import { CaptureFooter } from "@/features/items/ui/components/capture-footer";
import { CaptureLinkPreview } from "@/features/items/ui/components/capture-link-preview";
import { CaptureSourceAndNotes } from "@/features/items/ui/components/capture-source-fields";
import {
  DeriveAside,
  DeriveHeader,
  DeriveInsertRow,
  DeriveSource,
} from "@/features/items/ui/components/derive-workspace";
import { DiscardDraftDialog } from "@/features/items/ui/components/discard-draft-dialog";
import {
  DuplicateAlreadyIn,
  DuplicateDecision,
} from "@/features/items/ui/components/duplicate-source-warning";
import { CaptureImagePreview } from "@/features/items/ui/components/editor/draft-image";
import { SharedEditor } from "@/features/items/ui/components/editor/shared-editor";
import type {
  CaptureLayout,
  SharedEditorHandle,
} from "@/features/items/ui/components/editor/shared-editor.client";
import type {
  CaptureDraft,
  CaptureDefaults,
} from "@/features/items/ui/forms/capture-draft";
import {
  sourceHost,
  summarizeDraft,
} from "@/features/items/ui/forms/capture-kind";
import type { CaptureSummary } from "@/features/items/ui/forms/capture-kind";
import {
  checkedDraft,
  footerCounts,
  linkUrlMessage,
  plural,
  submissionMessages,
  titleOrigin,
} from "@/features/items/ui/forms/capture-status";
import type { CaptureState } from "@/features/items/ui/forms/capture-status";
import {
  captureContentIssues,
  captureDraftInput,
} from "@/features/items/ui/forms/capture-validation";
import type {
  CaptureOrigin,
  CaptureRequest,
} from "@/features/items/ui/forms/capture-validation";
import type {
  FileImportPreview,
  FileImportSource,
} from "@/features/items/ui/forms/file-import";
import { nameLengthLimit } from "@/lib/input-text";
import { isNotFound, isSignedOut, signInAgain } from "@/lib/orpc/errors";
import { rpcQuery } from "@/lib/orpc/query";
import {
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";
import { cn } from "@/lib/utils";

type SavedItem = Pick<CapturedItem, "id" | "title">;

const useCaptureForm = (
  defaults: CaptureDraft,
  capture: (input: CaptureRequest) => Promise<CapturedItem>,
  onSaved: (item: SavedItem) => void,
  snapshot: () => { content: unknown; inheritedLinkIndexes?: number[] },
  origin: CaptureOrigin
) =>
  useForm({
    defaultValues: defaults,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: captureDraftInput,
      onSubmit: () => {
        const issues = captureContentIssues(snapshot().content, origin);
        return issues.length === 0
          ? undefined
          : issues
              .map(({ message, path }) =>
                path.at(-1) === "url" ? linkUrlMessage : message
              )
              .join("\n");
      },
    },
    onSubmitMeta: { allowDuplicate: false },
    onSubmit: async ({ value, meta }) => {
      const input = captureRequest.parse({
        ...value,
        ...origin,
        ...snapshot(),
        allowDuplicate: meta.allowDuplicate,
      });
      const saved = await capture(input);
      if (!saved.replayed) {
        onSaved(saved);
      }
    },
  });

const copy = {
  capture: { title: "New Item", submit: "Save" },
  derive: { title: "Derive Item", submit: "Create Item" },
  import: { title: "New Item", submit: "Save" },
};

const quickKinds = new Set(["link", "text", "code", "image", "file"]);

const kindBars = {
  text: { kind: "Text", label: "Pasted text" },
  code: { kind: "Code", label: "Pasted code" },
  image: { kind: "Image", label: "Dropped image" },
  file: { kind: "File", label: "Dropped file" },
} as const;

const isBarKind = (kind: string): kind is keyof typeof kindBars =>
  kind in kindBars;

const kindBar = (summary: CaptureSummary) => {
  if (!isBarKind(summary.kind)) {
    return null;
  }
  const bar = kindBars[summary.kind];
  const status =
    summary.kind === "image" || summary.kind === "file"
      ? plural(summary.files, "file")
      : plural(summary.lines, "line");
  return <CaptureKindBar kind={bar.kind} label={bar.label} status={status} />;
};

const firstImageFile = (
  doc: ContentDocument["doc"] | null,
  files: DocumentCapture["files"]
) => {
  const image = doc?.content.find(({ type }) => type === "image");
  const attrs = image !== undefined && "attrs" in image ? image.attrs : null;
  const assetId =
    attrs !== null && attrs !== undefined && "assetId" in attrs
      ? attrs.assetId
      : undefined;
  return files.find((entry) => entry.assetId === assetId)?.file;
};

// The draft as it will appear among the destination's Items.
const DraftGhost = ({
  title,
  eyebrow,
  image,
}: {
  title: string;
  eyebrow?: string;
  image?: File;
}) => (
  <div className="flex h-[76px] min-w-0 flex-1 rounded-sm border-[1.5px] border-dashed border-border-strong p-1.5">
    {image ? (
      <div className="flex min-w-0 flex-1 overflow-hidden rounded-[3px] [&_img]:size-full [&_img]:max-h-none [&_img]:rounded-none [&_img]:object-cover [&>div]:size-full [&>div]:min-h-0 [&>div]:rounded-none [&>div]:border-0 [&>div]:p-0">
        <CaptureImagePreview file={image} alt="" />
      </div>
    ) : (
      <MiniTile
        eyebrow={eyebrow}
        title={title || "Untitled"}
        className="h-full overflow-hidden rounded-[3px] bg-black p-1.5 [&>:first-child:not(:last-child)]:text-[8px]/2.5 [&>:first-child:not(:last-child)]:text-code-line-number [&>:last-child]:line-clamp-2 [&>:last-child]:font-heavy [&>:last-child]:tracking-[-0.02em] [&>:last-child]:text-white"
      />
    )}
  </div>
);

// A link draft that has no name yet.
const UnnamedGhost = () => (
  <div className="flex h-[76px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-border-strong text-caption tracking-normal text-muted-foreground">
    <LinkIcon aria-hidden="true" className="size-4" />
    Draft
  </div>
);

const ghostEyebrow = (
  summary: CaptureSummary,
  itemType: string | undefined
) => {
  if (summary.kind === "link") {
    return sourceHost(summary.url);
  }
  if (summary.kind === "code" || summary.kind === "file") {
    return summary.filename ?? itemType;
  }
  return itemType;
};

// Quick drafts keep one kind bar; anything else gets the full editor with its
// toolbar. Both end with the grow line, so a block can follow a link or file.
const captureLayout = ({
  linkProblem,
  linkPreview,
  quick,
  summary,
  duplicate,
  decision,
  title,
  grow,
  insertRow,
}: {
  linkProblem?: string;
  linkPreview?: LinkPreview;
  quick: boolean;
  summary: CaptureSummary;
  duplicate: boolean;
  decision: ReactNode;
  title: ReactNode;
  grow: ReactNode;
  // Derive Item: Paper 06.3's plain document with an insert row.
  insertRow?: ReactNode;
}): CaptureLayout => {
  if (insertRow !== undefined) {
    return {
      linkProblem,
      toolbar: false,
      before: (
        <>
          {decision}
          {title}
          {insertRow}
        </>
      ),
      bodyClassName:
        "derive-editor flex flex-col gap-4 px-5 pt-8 pb-7 sm:px-10 lg:min-h-0 lg:flex-1 lg:overflow-y-auto",
      placeholder: "Type / for a block, or drop files here",
      pasteNote: false,
    };
  }
  const pagePreview = linkPreview?.status === "fetched" && (
    <CaptureLinkPreview
      key={linkPreview.url}
      url={linkPreview.url}
      metadata={linkPreview.metadata}
    />
  );
  if (!quick) {
    return {
      linkProblem,
      linkStatus: linkPreview?.status,
      toolbar: !duplicate,
      before: (
        <>
          {decision}
          {title}
        </>
      ),
      // Same shape as the quick layout, so a focused grow line is not remounted.
      after: (
        <>
          {pagePreview}
          {false}
          {grow}
        </>
      ),
      bodyClassName:
        "flex flex-col gap-4 px-5 py-6 sm:px-14 lg:min-h-0 lg:flex-1 lg:overflow-y-auto",
      placeholder: "Type / for a block, or drop files here",
    };
  }
  const titleFirst = summary.kind === "text" || summary.kind === "code";
  return {
    linkProblem,
    linkStatus: linkPreview?.status,
    toolbar: false,
    before: (
      <>
        {decision}
        {kindBar(summary)}
        {titleFirst && title}
      </>
    ),
    after: (
      <>
        {pagePreview}
        {!titleFirst && title}
        {grow}
      </>
    ),
    bodyClassName:
      "flex flex-col gap-6 px-5 py-8 sm:px-14 lg:min-h-0 lg:flex-1 lg:overflow-y-auto",
    placeholder: "Write something useful…",
    pasteNote: false,
  };
};

const EditorFallback = () => (
  <div className="flex flex-col gap-6 px-5 py-8 sm:px-14">
    <output className="sr-only">Loading editor…</output>
    <Skeleton className="h-10 w-full" />
    <Skeleton className="h-10 w-2/3" />
  </div>
);

type DuplicateMatch = NonNullable<
  ComponentProps<typeof DuplicateAlreadyIn>["match"]
>;

// Where it goes, Optional properties, then Source and Notes.
const CaptureAside = ({
  collections,
  match,
  values,
  summary,
  disabled,
  ghost,
  brief,
  onCollectionsChange,
  onDetailsChange,
  onSourcesChange,
  onNotesChange,
}: {
  collections: CollectionSummary[];
  match?: DuplicateMatch;
  values: CaptureDraft;
  summary: CaptureSummary;
  disabled: boolean;
  ghost: ReactNode;
  brief: boolean;
  onCollectionsChange: (next: string[]) => void;
  onDetailsChange: ComponentProps<typeof CaptureDetails>["onChange"];
  onSourcesChange: (next: CaptureDraft["sources"]) => void;
  onNotesChange: (next: string) => void;
}) => (
  <aside className="flex w-full shrink-0 flex-col gap-6 border-t border-divider px-5 pt-6 pb-7 sm:px-6 lg:w-80 lg:overflow-y-auto lg:border-t-0 lg:border-l">
    {match ? (
      <DuplicateAlreadyIn
        match={match}
        collections={collections}
        draftDestination={collections.find(
          ({ id }) => id === values.collectionIds[0]
        )}
      />
    ) : (
      <CaptureDestination
        collections={collections}
        selected={values.collectionIds}
        disabled={disabled}
        ghost={ghost}
        brief={brief}
        onChange={onCollectionsChange}
      />
    )}
    <CaptureDetails
      value={values}
      disabled={disabled}
      onChange={onDetailsChange}
    />
    <CaptureSourceAndNotes
      sources={values.sources}
      notes={values.notes ?? ""}
      summary={summary}
      disabled={disabled}
      onSourcesChange={onSourcesChange}
      onNotesChange={onNotesChange}
    />
  </aside>
);

const captureState = ({
  doc,
  preview,
  importing,
  sourceKind,
  derived,
  storedAssetIds,
  ...rest
}: {
  doc: ContentDocument["doc"] | null;
  preview: FileImportPreview | undefined;
  importing: boolean;
  sourceKind: FileImportSource["kind"] | undefined;
  // Derived and grown drafts always use the full editor.
  derived: boolean;
  // Files a template draft references without uploading them.
  storedAssetIds?: ReadonlySet<string>;
  duplicate: boolean;
  replayed: boolean;
  isSubmitting: boolean;
  failed: boolean;
  failureReason: string | undefined;
  pending: boolean;
  editorReady: boolean;
}): CaptureState & {
  ready: boolean;
  disabled: boolean;
  submitReady: boolean;
} => {
  const includedCount = preview?.includedPaths.length ?? 0;
  const summary = summarizeDraft(
    importing ? preview?.content.document.doc : doc
  );
  const ready = importing ? includedCount > 0 : rest.editorReady;
  const disabled = rest.isSubmitting || rest.duplicate || rest.replayed;
  const fileCount = importing ? includedCount : summary.files;
  return {
    ...rest,
    summary,
    importing,
    importKind: sourceKind === "zip" ? "ZIP" : "folder",
    quick: !importing && quickKinds.has(summary.kind) && !derived,
    fileCount,
    uploadCount:
      storedAssetIds && doc
        ? assetReferences({ version: 1, doc }).filter(
            ({ assetId }) => !storedAssetIds.has(assetId)
          ).length
        : fileCount,
    ready,
    disabled,
    submitReady: ready && !disabled,
  };
};

// "Navigation Menu" beside its site's name, not "Navigation Menu – Radix".
const withoutSite = (title: string, site: string | undefined) => {
  if (site === undefined || !title.endsWith(site)) {
    return title;
  }
  return title.slice(0, -site.length).replace(/\s+[–—|·:-]\s+$/u, "") || title;
};

const draftGhost = (
  state: CaptureState,
  values: Pick<CaptureDraft, "title" | "itemType">,
  {
    unnamed,
    site,
    image,
  }: { unnamed: boolean; site?: string; image: () => File | undefined }
) =>
  unnamed ? (
    <UnnamedGhost />
  ) : (
    <DraftGhost
      title={withoutSite(values.title, site)}
      eyebrow={
        state.importing
          ? plural(state.fileCount, "file")
          : (site ?? ghostEyebrow(state.summary, values.itemType))
      }
      image={
        state.summary.kind === "image" && !state.importing ? image() : undefined
      }
    />
  );

const CaptureHeader = ({
  title,
  status,
  disabled,
  onClose,
}: {
  title: string;
  status: string | null;
  disabled: boolean;
  onClose: () => void;
}) => (
  <header className="flex h-14 shrink-0 items-center gap-3 border-b border-divider pr-4 pl-7">
    <DialogTitle className="text-base font-bold">{title}</DialogTitle>
    <DialogDescription className="min-w-0 truncate text-body-sm text-subtle-foreground">
      {status === null ? "Draft" : `Draft · ${status}`}
    </DialogDescription>
    <span className="flex-1" />
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Close"
      disabled={disabled}
      onClick={onClose}
    >
      <XIcon
        aria-hidden="true"
        className="stroke-[2.4] text-muted-foreground"
      />
    </Button>
  </header>
);

const ImportBody = ({
  decision,
  title,
  disabled,
  fileImport,
}: {
  decision: ReactNode;
  title: ReactNode;
  disabled: boolean;
  fileImport: ReturnType<typeof useCaptureFileImport>;
}) => {
  const { preview, selectSource: handleSelectSource } = fileImport;
  return (
    <div className="flex flex-col gap-6 px-5 py-8 sm:px-14 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
      {decision}
      <CaptureFileImport
        disabled={disabled}
        pending={fileImport.pending}
        source={fileImport.source}
        preview={preview}
        error={fileImport.error}
        onSelect={handleSelectSource}
      />
      {preview && title}
      {preview && <ImportPreview preview={preview} />}
    </div>
  );
};

type DetailsChange = ComponentProps<typeof CaptureDetails>["onChange"];

const applyDetails = (
  form: ReturnType<typeof useCaptureForm>,
  next: Parameters<DetailsChange>[0]
) => {
  if ("itemType" in next) {
    form.setFieldValue("itemType", next.itemType);
  }
  if ("stance" in next) {
    form.setFieldValue("stance", next.stance);
  }
  if (next.tags !== undefined) {
    form.setFieldValue("tags", next.tags);
  }
};

// Derive Item names its source in the header; Capture shows the draft status.
const ModeHeader = ({
  derivedFrom,
  title,
  status,
  disabled,
  onClose,
}: ComponentProps<typeof CaptureHeader> & { derivedFrom?: ItemDetail }) =>
  derivedFrom ? (
    <DeriveHeader source={derivedFrom} disabled={disabled} onClose={onClose} />
  ) : (
    <CaptureHeader
      title={title}
      status={status}
      disabled={disabled}
      onClose={onClose}
    />
  );

// Derive Item keeps the source's Destination first and folds the rest under
// More properties; Capture shows its usual aside.
const ModeAside = ({
  derivedFrom,
  fromTemplate,
  ...props
}: ComponentProps<typeof CaptureAside> & {
  derivedFrom?: ItemDetail;
  fromTemplate?: boolean;
}) => {
  const {
    collections,
    values,
    summary,
    disabled,
    onCollectionsChange,
    onDetailsChange,
    onSourcesChange,
    onNotesChange,
  } = props;
  if (derivedFrom === undefined) {
    return <CaptureAside {...props} />;
  }
  return (
    <DeriveAside
      collections={collections}
      source={derivedFrom}
      suggestSource={fromTemplate !== true}
      value={values}
      disabled={disabled}
      onCollectionsChange={onCollectionsChange}
    >
      <CaptureDetails
        value={values}
        disabled={disabled}
        itemType={false}
        onChange={onDetailsChange}
      />
      <CaptureSourceAndNotes
        sources={values.sources}
        notes={values.notes ?? ""}
        // Links kept from a template do not become Sources.
        summary={
          fromTemplate === true ? { ...summary, url: undefined } : summary
        }
        disabled={disabled}
        onSourcesChange={onSourcesChange}
        onNotesChange={onNotesChange}
      />
    </DeriveAside>
  );
};

// Whether closing the form would lose anything the owner entered.
const isStarted = (
  { summary, invalid }: { summary: CaptureSummary; invalid: boolean },
  source: FileImportSource | undefined,
  values: CaptureDraft,
  initial: CaptureDraft
) =>
  invalid ||
  summary.kind !== "empty" ||
  source !== undefined ||
  values.title.trim() !== "" ||
  Boolean(values.notes?.trim()) ||
  values.sources.length > 0 ||
  Boolean(values.tags?.length) ||
  values.stance !== initial.stance ||
  values.itemType !== initial.itemType;

// Files pasted anywhere in the dialog go to the editor.
const pasteFiles = (
  event: ClipboardEvent<HTMLFormElement>,
  editor: SharedEditorHandle | null
) => {
  if (!event.defaultPrevented && event.clipboardData.files.length > 0) {
    event.preventDefault();
    editor?.pasteFiles([...event.clipboardData.files]);
  }
};

const useCaptureMutation = () => {
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  return useMutation(
    rpcQuery.items.capture.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: refreshOutdated,
    })
  );
};

const useCaptureSubmission = () => {
  const mutation = useCaptureMutation();
  const draftId = useRef<string | null>(null);
  const replayed = mutation.data?.replayed ? mutation.data : undefined;
  return {
    mutation,
    replayed,
    submit: async (input: CaptureRequest) => {
      const id = draftId.current ?? crypto.randomUUID();
      draftId.current = id;
      return await mutation.mutateAsync({ ...input, id });
    },
    prepareSeparate: () => {
      if (replayed) {
        draftId.current = crypto.randomUUID();
      }
    },
  };
};

// The duplicate decision a CONFLICT carries, if the last save hit one.
const duplicateConflict = (
  error: ReturnType<typeof useCaptureMutation>["error"]
) => (isDefinedError(error) && error.code === "CONFLICT" ? error.data : null);

const draftOrigin = (
  source: ItemDetail | undefined,
  fromTemplate: boolean | undefined
): CaptureOrigin =>
  fromTemplate === true
    ? { templateSourceItemId: source?.id }
    : { derivedFromItemId: source?.id };

// A filled template references the template's stored files.
const templateAssetIds = (
  defaults: CaptureDefaults,
  fromTemplate: boolean | undefined
) =>
  fromTemplate === true
    ? new Set(
        assetReferences(defaults.content.document).map(({ assetId }) => assetId)
      )
    : undefined;

// Ready to save as it opens. A derived draft is opened to be written in, even
// with its title given.
const isPrefilled = (defaults: CaptureDefaults, source?: ItemDetail) =>
  source === undefined && defaults.metadata.title !== "";

// Why a save failed, when the owner can do something about it.
const captureFailureReason = (
  error: ReturnType<typeof useCaptureMutation>["error"],
  {
    fromTemplate,
    inCollection,
  }: { fromTemplate?: boolean; inCollection: boolean }
) => {
  if (isSignedOut(error)) {
    return signInAgain;
  }
  return fromTemplate === true && isNotFound(error)
    ? `The template${inCollection ? " or a selected Collection" : ""} is no longer available. It may be in Trash.`
    : undefined;
};

// The Item the footer offers to open; null when the match is not readable.
const duplicateMatchId = (duplicate: ReturnType<typeof duplicateConflict>) =>
  duplicate ? (duplicate.matches[0]?.id ?? null) : undefined;

// Derive Item's insert row: Block, Code, Image, File and the Item type.
const DeriveDocumentRow = ({
  editor,
  disabled,
  editorReady,
  itemType,
  onItemTypeChange,
}: {
  editor: RefObject<SharedEditorHandle | null>;
  disabled: boolean;
  editorReady: boolean;
  itemType: CaptureDraft["itemType"];
  onItemTypeChange: (itemType: CaptureDraft["itemType"]) => void;
}) => (
  <DeriveInsertRow
    disabled={disabled || !editorReady}
    onAppend={(type) => {
      editor.current?.append(type);
    }}
    onChooseFiles={() => {
      editor.current?.chooseFiles();
    }}
  >
    <InlineItemTypeSelect
      value={itemType}
      disabled={disabled}
      onChange={onItemTypeChange}
    />
  </DeriveInsertRow>
);

// Names the draft until the owner does: after the folder or ZIP, the page a
// lone link points at, or the Content itself.
const useDraftTitle = (
  form: ReturnType<typeof useCaptureForm>,
  doc: ContentDocument["doc"] | null,
  {
    readable,
    named,
    importTitle,
  }: { readable: boolean; named?: boolean; importTitle?: string }
) => {
  const { kind, url } = summarizeDraft(doc);
  const linkPreview = useLinkPreview(
    readable && kind === "link" ? url : undefined
  );
  // A page may name itself longer than an Item title can be, or with nothing.
  const page = linkPreview?.metadata.title?.slice(0, nameLengthLimit).trim();
  const pageTitle = page === "" ? undefined : page;
  const [derivedTitle, setDerivedTitle] = useState<string>();
  const autoTitle = importTitle ?? pageTitle ?? derivedTitle;
  useEffect(() => {
    if (
      autoTitle !== undefined &&
      named !== true &&
      form.getFieldMeta("title")?.isDirty !== true
    ) {
      form.setFieldValue("title", autoTitle, { dontUpdateMeta: true });
    }
  }, [form, autoTitle, named]);
  return {
    linkPreview,
    pageTitle,
    site: linkPreview?.metadata.site,
    setDerivedTitle,
  };
};

const workspaceHeight = (fromTemplate: boolean | undefined) =>
  fromTemplate === true
    ? "sm:h-[calc(100dvh-7rem)]"
    : "sm:h-[calc(100dvh-7.5rem)]";

export const QuickCaptureForm = ({
  defaults,
  derivedFrom,
  fromTemplate,
  fileImport,
  open,
  discarded,
  onClose,
  onCancel,
  onKeep,
  onSaved,
}: {
  defaults: CaptureDefaults;
  // Derive Item (Paper 06.3): the source beside the editor.
  derivedFrom?: ItemDetail;
  // The defaults are that source's filled template, ready to edit.
  fromTemplate?: boolean;
  fileImport?: { source?: FileImportSource };
  open: boolean;
  // Only kept until Undo is no longer offered.
  discarded?: boolean;
  onClose: () => void;
  onCancel: (draft: { started: boolean }) => void;
  // Escape, an outside click and X keep a started draft for later. Without
  // it they ask before discarding one. Cancel always discards.
  onKeep?: () => void;
  onSaved: (item: SavedItem) => void;
}) => {
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const saveRef = useRef<HTMLButtonElement>(null);
  const existingRef = useRef<HTMLAnchorElement>(null);
  const editorRef = useRef<SharedEditorHandle>(null);
  const [editorReady, setEditorReady] = useState(false);
  // Growing a quick draft opens the full document with its toolbar. A draft
  // that opens as a document keeps its toolbar while its first block is
  // typed or inserted.
  const [grown, setGrown] = useState(
    () => !quickKinds.has(summarizeDraft(defaults.content.document.doc).kind)
  );
  // The last edit left Content that can't be saved, such as a broken URL.
  const [invalid, setInvalid] = useState(false);
  const [doc, setDoc] = useState<ContentDocument["doc"] | null>(
    defaults.content.document.doc
  );
  const importing = fileImport !== undefined;
  const fileImportState = useCaptureFileImport(fileImport?.source);
  const { preview, pending } = fileImportState;
  const prefilled = isPrefilled(defaults, derivedFrom);
  useEffect(() => {
    if (editorReady && prefilled) {
      saveRef.current?.focus();
    }
  }, [editorReady, prefilled]);
  const id = useId();
  const { mutation, replayed, submit, prepareSeparate } =
    useCaptureSubmission();
  const captureOrigin = draftOrigin(derivedFrom, fromTemplate);
  const duplicate = duplicateConflict(mutation.error);
  const form = useCaptureForm(
    defaults.metadata,
    submit,
    onSaved,
    () => ({
      content: importing ? preview?.content : editorRef.current?.snapshot(),
      ...(fromTemplate === true && !importing
        ? { inheritedLinkIndexes: editorRef.current?.snapshotInheritedLinks() }
        : {}),
    }),
    captureOrigin
  );
  const { linkPreview, pageTitle, site, setDerivedTitle } = useDraftTitle(
    form,
    doc,
    {
      readable: !importing && derivedFrom === undefined && !invalid,
      // The template names its draft, not the first line.
      named: fromTemplate,
      importTitle: preview?.title,
    }
  );
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const submissionErrors = useSelector(form.store, (state) => state.errors);
  const values = useSelector(form.store, (state) => state.values);
  const titleDirty = useSelector(
    form.store,
    (state) => state.fieldMeta.title?.isDirty === true
  );
  const mode = derivedFrom ? copy.derive : copy.capture;
  const state = captureState({
    doc,
    preview,
    importing,
    sourceKind: fileImportState.source?.kind,
    derived: derivedFrom !== undefined || grown,
    storedAssetIds: templateAssetIds(defaults, fromTemplate),
    duplicate: duplicate !== null,
    replayed: Boolean(replayed),
    isSubmitting,
    failed: mutation.isError,
    failureReason: captureFailureReason(mutation.error, {
      fromTemplate,
      inCollection: values.collectionIds.length > 0,
    }),
    pending,
    editorReady,
  });
  const { ready, disabled, submitReady } = state;
  const save = async () => {
    if (!submitReady) {
      return;
    }
    await form.handleSubmit().catch(() => {
      // Query retains the failure. Saving disabled what had the focus, so it
      // goes on to the next step: open the duplicate, or save again.
      keepPageFocus(() => existingRef.current ?? saveRef.current);
    });
    if (form.state.isValid) {
      return;
    }
    // Typing goes on where something is missing, not on the Save button.
    if (
      importing ||
      captureContentIssues(editorRef.current?.snapshot(), captureOrigin)
        .length === 0
    ) {
      document
        .querySelector<HTMLElement>(`#${CSS.escape(`${id}-title`)}`)
        ?.focus();
    } else {
      editorRef.current?.focus();
    }
  };
  const [confirming, setConfirming] = useState(false);
  const started = isStarted(
    { summary: state.summary, invalid },
    fileImportState.source,
    values,
    defaults.metadata
  );
  // Drafts outlive a change of page but not a reload or a closed tab.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (started && discarded !== true) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [started, discarded]);
  const dismiss = () => {
    if (!started) {
      onClose();
    } else if (onKeep) {
      onKeep();
    } else {
      setConfirming(true);
    }
  };
  const { summary, linkProblem, unnamed, error, blocked, failed, status } =
    checkedDraft(state, {
      messages: submissionMessages(submissionErrors),
      invalid,
      titleDirty,
    });
  const title = !unnamed && (
    <form.Field name="title">
      {(field) => (
        <CaptureTitle
          id={`${id}-title`}
          value={field.state.value}
          origin={titleOrigin(state, {
            dirty: titleDirty,
            value: values.title,
            page: pageTitle,
          })}
          muted={state.duplicate}
          bare={derivedFrom !== undefined}
          disabled={disabled || !ready}
          onChange={field.handleChange}
          onEnter={() => {
            editorRef.current?.focus();
          }}
        />
      )}
    </form.Field>
  );
  const decision = duplicate !== null && (
    <DuplicateDecision
      matches={duplicate.matches}
      collections={collections}
      onOpenExisting={onClose}
    />
  );
  const layout = captureLayout({
    linkProblem,
    linkPreview,
    quick: state.quick,
    summary,
    duplicate: state.duplicate,
    decision,
    title,
    grow: !state.duplicate && (
      <CaptureGrowLine
        disabled={disabled || !editorReady}
        onAppend={(type) => {
          setGrown(true);
          editorRef.current?.append(type);
        }}
        onChooseFiles={() => {
          setGrown(true);
          editorRef.current?.chooseFiles();
        }}
      />
    ),
    insertRow: derivedFrom && (
      <DeriveDocumentRow
        editor={editorRef}
        disabled={disabled}
        editorReady={editorReady}
        itemType={values.itemType}
        onItemTypeChange={(itemType) => {
          applyDetails(form, { itemType });
        }}
      />
    ),
  });
  const ghost = draftGhost(state, values, {
    unnamed,
    site,
    image: () => firstImageFile(doc, defaults.content.files),
  });
  const [firstMatch] = duplicate?.matches ?? [];
  const onCollectionsChange = (next: string[]) => {
    form.setFieldValue("collectionIds", next);
  };
  const onDetailsChange: DetailsChange = (next) => {
    applyDetails(form, next);
  };
  const onSourcesChange = (next: CaptureDraft["sources"]) => {
    form.setFieldValue("sources", next);
  };
  const onNotesChange = (next: string) => {
    form.setFieldValue("notes", next);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !isSubmitting) {
          dismiss();
        }
      }}
    >
      <DialogContent
        keptOpen={open}
        data-primary-dialog={open ? "" : undefined}
        className={cn(
          "flex h-[calc(100dvh-2rem)] max-w-none",
          derivedFrom
            ? "w-[min(1320px,calc(100%-2rem))]"
            : "w-[min(1120px,calc(100%-2rem))]",
          "flex-col gap-0 overflow-hidden rounded-lg border border-border-raised bg-card p-0 shadow-[0_24px_64px_#00000066] sm:max-w-none",
          workspaceHeight(fromTemplate)
        )}
        initialFocus={() => {
          if (prefilled || !editorReady) {
            return saveRef.current;
          }
          editorRef.current?.focus();
          return false;
        }}
        showCloseButton={false}
      >
        <ModeHeader
          derivedFrom={derivedFrom}
          title={mode.title}
          status={status}
          disabled={isSubmitting}
          onClose={dismiss}
        />
        <form
          className="flex min-h-0 flex-1 flex-col"
          onPaste={(event) => {
            pasteFiles(event, editorRef.current);
          }}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          onKeyDownCapture={(event) => {
            // Before the editor, which would add a line break.
            if (
              event.key === "Enter" &&
              (event.metaKey || event.ctrlKey) &&
              event.target instanceof Node &&
              event.currentTarget.contains(event.target)
            ) {
              event.preventDefault();
              event.stopPropagation();
              void save();
            }
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
            {derivedFrom && (
              <DeriveSource
                source={derivedFrom}
                onQuote={(quote) => {
                  setGrown(true);
                  editorRef.current?.quote(quote, {
                    title: derivedFrom.title,
                    href: new URL(
                      `/items/${derivedFrom.id}`,
                      window.location.origin
                    ).href,
                  });
                }}
              />
            )}
            <div className="flex min-w-0 flex-col lg:min-h-0 lg:flex-1">
              {importing ? (
                <ImportBody
                  decision={decision}
                  title={title}
                  disabled={disabled}
                  fileImport={fileImportState}
                />
              ) : (
                <Suspense fallback={<EditorFallback />}>
                  <SharedEditor
                    ref={editorRef}
                    initial={defaults.content}
                    templateSource={
                      fromTemplate === true ? derivedFrom : undefined
                    }
                    disabled={disabled}
                    layout={layout}
                    autoFocus={!prefilled}
                    onReady={() => {
                      setEditorReady(true);
                    }}
                    onChange={(next) => {
                      setInvalid(next === null);
                      if (next) {
                        setDoc(next.doc);
                      }
                    }}
                    onDerivedTitle={setDerivedTitle}
                  />
                </Suspense>
              )}
            </div>
            <ModeAside
              derivedFrom={derivedFrom}
              fromTemplate={fromTemplate}
              collections={collections}
              match={firstMatch}
              values={values}
              summary={summary}
              disabled={disabled}
              ghost={ghost}
              brief={blocked}
              onCollectionsChange={onCollectionsChange}
              onDetailsChange={onDetailsChange}
              onSourcesChange={onSourcesChange}
              onNotesChange={onNotesChange}
            />
          </div>
          <CaptureFooter
            collections={collections}
            collectionIds={values.collectionIds}
            counts={footerCounts(state, fromTemplate)}
            error={error}
            failed={failed}
            duplicateMatchId={duplicateMatchId(duplicate)}
            replayed={replayed}
            isSubmitting={isSubmitting}
            ready={ready}
            submitLabel={mode.submit}
            fromTemplate={fromTemplate}
            saveRef={saveRef}
            existingRef={existingRef}
            onClose={() => {
              onCancel({ started });
            }}
            onKeepDraft={() => {
              mutation.reset();
            }}
            onCreateSeparate={async () => {
              prepareSeparate();
              await form.handleSubmit({ allowDuplicate: duplicate !== null });
            }}
          />
        </form>
        <DiscardDraftDialog
          open={confirming}
          onOpenChange={setConfirming}
          onDiscard={onClose}
        />
      </DialogContent>
    </Dialog>
  );
};
