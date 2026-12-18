import { isDefinedError } from "@orpc/client";
import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import type { QueryKey } from "@tanstack/react-query";
import { createClientOnlyFn } from "@tanstack/react-start";
import { XIcon } from "lucide-react";
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import type { ComponentProps, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { membershipQueryKeys } from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import type { ContentDocument } from "@/features/items/content/schema";
import { useCaptureFileImport } from "@/features/items/hooks/use-capture-file-import";
import { captureInput, documentCapture } from "@/features/items/schemas";
import type {
  CaptureInput,
  CapturedItem,
  DocumentCapture,
  ItemDetail,
} from "@/features/items/schemas";
import {
  CaptureDestination,
  MiniTile,
} from "@/features/items/ui/components/capture-destination";
import { CaptureDetails } from "@/features/items/ui/components/capture-details";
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
import { CaptureSourceAndNotes } from "@/features/items/ui/components/capture-source-fields";
import {
  DuplicateAlreadyIn,
  DuplicateDecision,
} from "@/features/items/ui/components/duplicate-source-warning";
import { CaptureImagePreview } from "@/features/items/ui/components/editor/draft-image";
import type {
  CaptureLayout,
  SharedEditorHandle,
} from "@/features/items/ui/components/editor/shared-editor.client";
import { captureDraftInput } from "@/features/items/ui/forms/capture-draft";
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
  draftStatus,
  footerCounts,
  footerError,
  plural,
  submissionMessages,
  titleOrigin,
} from "@/features/items/ui/forms/capture-status";
import type { CaptureState } from "@/features/items/ui/forms/capture-status";
import type {
  FileImportPreview,
  FileImportSource,
} from "@/features/items/ui/forms/file-import";
import { rpcQuery } from "@/lib/orpc/query";

type SavedItem = Pick<CapturedItem, "id" | "title">;
const SharedEditor = lazy(
  createClientOnlyFn(
    async () =>
      await import("@/features/items/ui/components/editor/shared-editor.client")
  )
);

const useCaptureForm = (
  defaults: CaptureDraft,
  capture: (input: CaptureInput) => Promise<SavedItem>,
  onSaved: (item: SavedItem) => void,
  snapshot: () => unknown
) =>
  useForm({
    defaultValues: defaults,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: captureDraftInput,
      onSubmit: () => {
        const result = documentCapture.safeParse(snapshot());
        return result.success
          ? undefined
          : result.error.issues.map(({ message }) => message).join(" ");
      },
    },
    onSubmitMeta: { allowDuplicate: false },
    onSubmit: async ({ value, meta }) => {
      const input = captureInput.parse({
        ...value,
        content: documentCapture.parse(snapshot()),
        allowDuplicate: meta.allowDuplicate,
      });
      const saved = await capture(input);
      onSaved(saved);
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
        className="rounded-[3px] bg-black px-1.5 py-1.5"
      />
    )}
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
  quick,
  summary,
  duplicate,
  decision,
  title,
  grow,
}: {
  quick: boolean;
  summary: CaptureSummary;
  duplicate: boolean;
  decision: ReactNode;
  title: ReactNode;
  grow: ReactNode;
}): CaptureLayout => {
  if (!quick) {
    return {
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
        {!titleFirst && title}
        {grow}
      </>
    ),
    bodyClassName:
      "flex flex-col gap-6 px-5 py-8 sm:px-14 lg:min-h-0 lg:flex-1 lg:overflow-y-auto",
    placeholder: "Write something useful…",
  };
};

const EditorFallback = () => (
  <div className="flex flex-col gap-6 px-5 py-8 sm:px-14">
    <output className="sr-only">Loading editor…</output>
    <Skeleton className="h-10 w-full" />
    <Skeleton className="h-10 w-2/3" />
  </div>
);

const DerivedFrom = ({ title }: { title: string }) => (
  <section aria-label="Source Item" className="flex flex-col gap-1.5">
    <h3 className="text-caption text-subtle-foreground">Derived from</h3>
    <p className="text-sm font-semibold wrap-anywhere text-foreground">
      {title}
    </p>
  </section>
);

type DuplicateMatch = NonNullable<
  ComponentProps<typeof DuplicateAlreadyIn>["match"]
>;

// Where it goes, Optional properties, then Source and Notes.
const CaptureAside = ({
  collections,
  derivedFrom,
  match,
  values,
  summary,
  disabled,
  ghost,
  onCollectionsChange,
  onDetailsChange,
  onSourcesChange,
  onNotesChange,
}: {
  collections: CollectionSummary[];
  derivedFrom?: Pick<ItemDetail, "id" | "title">;
  match?: DuplicateMatch;
  values: CaptureDraft;
  summary: CaptureSummary;
  disabled: boolean;
  ghost: ReactNode;
  onCollectionsChange: (next: string[]) => void;
  onDetailsChange: ComponentProps<typeof CaptureDetails>["onChange"];
  onSourcesChange: (next: CaptureDraft["sources"]) => void;
  onNotesChange: (next: string) => void;
}) => (
  <aside className="flex w-full shrink-0 flex-col gap-6 border-t border-divider px-5 pt-6 pb-7 sm:px-6 lg:w-80 lg:overflow-y-auto lg:border-t-0 lg:border-l">
    {derivedFrom && <DerivedFrom title={derivedFrom.title} />}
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
  ...rest
}: {
  doc: ContentDocument["doc"] | null;
  preview: FileImportPreview | undefined;
  importing: boolean;
  sourceKind: FileImportSource["kind"] | undefined;
  // Derived and grown drafts always use the full editor.
  derived: boolean;
  duplicate: boolean;
  isSubmitting: boolean;
  failed: boolean;
  pending: boolean;
  editorReady: boolean;
}): CaptureState & { ready: boolean } => {
  const includedCount = preview?.includedPaths.length ?? 0;
  const summary = summarizeDraft(
    importing ? preview?.content.document.doc : doc
  );
  return {
    ...rest,
    summary,
    importing,
    importKind: sourceKind === "zip" ? "ZIP" : "folder",
    quick: !importing && quickKinds.has(summary.kind) && !derived,
    fileCount: importing ? includedCount : summary.files,
    ready: importing ? includedCount > 0 : rest.editorReady,
  };
};

const draftGhost = (
  state: CaptureState,
  values: Pick<CaptureDraft, "title" | "itemType">,
  image: () => File | undefined
) => (
  <DraftGhost
    title={values.title}
    eyebrow={
      state.importing
        ? plural(state.fileCount, "file")
        : ghostEyebrow(state.summary, values.itemType)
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
  status: string;
  disabled: boolean;
  onClose: () => void;
}) => (
  <header className="flex h-14 shrink-0 items-center gap-3 border-b border-divider pr-4 pl-7">
    <DialogTitle className="text-base font-bold">{title}</DialogTitle>
    <DialogDescription className="min-w-0 truncate text-body-sm text-subtle-foreground">
      Draft · {status}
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
      <XIcon aria-hidden="true" className="text-muted-foreground" />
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

const useCaptureMutation = () => {
  const client = useQueryClient();
  return useMutation(
    rpcQuery.items.capture.mutationOptions({
      onSuccess: async ({ id: itemId }, { derivedFromItemId }) => {
        const keys: QueryKey[] = membershipQueryKeys(itemId);
        if (derivedFromItemId !== undefined) {
          keys.push(
            rpcQuery.items.detail.key({ input: { id: derivedFromItemId } })
          );
        }
        await Promise.all(
          keys.map(async (queryKey) => {
            await client.invalidateQueries({ queryKey });
          })
        );
      },
    })
  );
};

export const QuickCaptureForm = ({
  defaults,
  derivedFrom,
  fileImport,
  onClose,
  onSaved,
}: {
  defaults: CaptureDefaults;
  derivedFrom?: Pick<ItemDetail, "id" | "title">;
  fileImport?: { source?: FileImportSource };
  onClose: () => void;
  onSaved: (item: SavedItem) => void;
}) => {
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const saveRef = useRef<HTMLButtonElement>(null);
  const editorRef = useRef<SharedEditorHandle>(null);
  const [editorReady, setEditorReady] = useState(false);
  // Growing a quick draft opens the full document with its toolbar. A draft
  // that opens as a document keeps its toolbar while its first block is
  // typed or inserted.
  const [grown, setGrown] = useState(
    () => !quickKinds.has(summarizeDraft(defaults.content.document.doc).kind)
  );
  const [doc, setDoc] = useState<ContentDocument["doc"] | null>(
    defaults.content.document.doc
  );
  const importing = fileImport !== undefined;
  const fileImportState = useCaptureFileImport(fileImport?.source);
  const { preview, pending } = fileImportState;
  const prefilled = defaults.metadata.title !== "";
  useEffect(() => {
    if (editorReady && prefilled) {
      saveRef.current?.focus();
    }
  }, [editorReady, prefilled]);
  const id = useId();
  const mutation = useCaptureMutation();
  const duplicate =
    isDefinedError(mutation.error) && mutation.error.code === "CONFLICT"
      ? mutation.error.data
      : null;
  const form = useCaptureForm(
    defaults.metadata,
    async (input) =>
      await mutation.mutateAsync({
        ...input,
        derivedFromItemId: derivedFrom?.id,
      }),
    onSaved,
    () => (importing ? preview?.content : editorRef.current?.snapshot())
  );
  const keepDerivedTitle = (derived: string) => {
    if (form.getFieldMeta("title")?.isDirty !== true) {
      form.setFieldValue("title", derived, { dontUpdateMeta: true });
    }
  };
  const importTitle = preview?.title;
  useEffect(() => {
    if (
      importTitle !== undefined &&
      form.getFieldMeta("title")?.isDirty !== true
    ) {
      form.setFieldValue("title", importTitle, { dontUpdateMeta: true });
    }
  }, [form, importTitle]);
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
    duplicate: duplicate !== null,
    isSubmitting,
    failed: mutation.isError,
    pending,
    editorReady,
  });
  const { summary, ready } = state;
  const disabled = isSubmitting || state.duplicate;
  const error = footerError(submissionMessages(submissionErrors), state);
  const title = (
    <form.Field name="title">
      {(field) => (
        <CaptureTitle
          id={`${id}-title`}
          value={field.state.value}
          origin={titleOrigin(state, {
            dirty: titleDirty,
            value: values.title,
          })}
          muted={state.duplicate}
          disabled={disabled || !ready}
          onChange={field.handleChange}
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
  });
  const ghost = draftGhost(state, values, () =>
    firstImageFile(doc, defaults.content.files)
  );
  const [firstMatch] = duplicate?.matches ?? [];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) {
          onClose();
        }
      }}
    >
      <DialogContent
        className="flex h-[calc(100dvh-2rem)] w-[min(1120px,calc(100%-2rem))] max-w-none flex-col gap-0 overflow-hidden rounded-xl border border-border-raised bg-card p-0 shadow-[0_24px_64px_#00000066] sm:h-[calc(100dvh-7.5rem)] sm:max-w-none"
        initialFocus={prefilled ? saveRef : undefined}
        showCloseButton={false}
      >
        <CaptureHeader
          title={mode.title}
          status={draftStatus(state, error !== undefined)}
          disabled={isSubmitting}
          onClose={onClose}
        />
        <form
          className="flex min-h-0 flex-1 flex-col"
          onPaste={(event) => {
            if (
              !event.defaultPrevented &&
              event.clipboardData.files.length > 0
            ) {
              event.preventDefault();
              editorRef.current?.pasteFiles([...event.clipboardData.files]);
            }
          }}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!isSubmitting && ready) {
              void form.handleSubmit().catch(() => {
                /* Query retains the failure. */
              });
            }
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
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
                    disabled={disabled}
                    layout={layout}
                    autoFocus={!prefilled}
                    onReady={() => {
                      setEditorReady(true);
                    }}
                    onChange={(next) => {
                      if (next) {
                        setDoc(next.doc);
                      }
                    }}
                    onDerivedTitle={keepDerivedTitle}
                  />
                </Suspense>
              )}
            </div>
            <CaptureAside
              collections={collections}
              derivedFrom={derivedFrom}
              match={firstMatch}
              values={values}
              summary={summary}
              disabled={disabled}
              ghost={ghost}
              onCollectionsChange={(next) => {
                form.setFieldValue("collectionIds", next);
              }}
              onDetailsChange={(next) => {
                if ("itemType" in next) {
                  form.setFieldValue("itemType", next.itemType);
                }
                if ("stance" in next) {
                  form.setFieldValue("stance", next.stance);
                }
                if (next.tags !== undefined) {
                  form.setFieldValue("tags", next.tags);
                }
              }}
              onSourcesChange={(next) => {
                form.setFieldValue("sources", next);
              }}
              onNotesChange={(next) => {
                form.setFieldValue("notes", next);
              }}
            />
          </div>
          <CaptureFooter
            collections={collections}
            collectionIds={values.collectionIds}
            counts={footerCounts(state)}
            error={error}
            duplicateMatchId={duplicate ? (firstMatch?.id ?? null) : undefined}
            isSubmitting={isSubmitting}
            ready={ready}
            submitLabel={mode.submit}
            saveRef={saveRef}
            onClose={onClose}
            onKeepDraft={() => {
              mutation.reset();
            }}
            onCreateSeparate={async () => {
              await form.handleSubmit({ allowDuplicate: true });
            }}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
};
