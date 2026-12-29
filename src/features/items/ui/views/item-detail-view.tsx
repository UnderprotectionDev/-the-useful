import { noop, useSuspenseQuery } from "@tanstack/react-query";
import {
  Link,
  useHydrated,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { Archive } from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { keepPageFocus } from "@/components/layout/route-focus";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { codeBlocks } from "@/features/items/content/agent-context";
import { assetReferences } from "@/features/items/content/serialization";
import { templateTitle } from "@/features/items/content/templates";
import type { ItemDetail } from "@/features/items/schemas";
import { DownloadPackage } from "@/features/items/ui/components/content/detail-actions";
import { DetailContent } from "@/features/items/ui/components/content/detail-content";
import {
  formatBytes,
  readingFiles,
} from "@/features/items/ui/components/content/detail-files";
import {
  commonFileFolder,
  resolveStoredFileLink,
  FileOverview,
  FileRecordHeader,
} from "@/features/items/ui/components/content/file-overview";
import { FilePreview } from "@/features/items/ui/components/content/file-preview";
import {
  fileKey,
  FileTree,
} from "@/features/items/ui/components/content/file-tree";
import type { StoredFile } from "@/features/items/ui/components/content/file-tree";
import {
  ImageViewerContext,
  ImageViewerReturnContext,
  RegionCommentItemContext,
} from "@/features/items/ui/components/content/stored-image";
import type { ViewedImage } from "@/features/items/ui/components/content/stored-image";
import {
  AgentByline,
  FirstChangeNote,
} from "@/features/items/ui/components/detail/agent-byline";
import { DeprecateOfferProvider } from "@/features/items/ui/components/detail/deprecate-offer";
import { ImageViewer } from "@/features/items/ui/components/detail/image-viewer";
import { AssessmentNotices } from "@/features/items/ui/components/detail/item-assessment";
import {
  FileInspectorDetails,
  ItemInspector,
  StoredFiles,
} from "@/features/items/ui/components/detail/item-inspector";
import type { InspectorTab } from "@/features/items/ui/components/detail/item-inspector";
import {
  CopyForAgent,
  DownloadOriginal,
  HeaderDivider,
  InspectorToggle,
  ItemHeaderPath,
  ItemMoreMenu,
  itemCollection,
  ModeSwitch,
  OpenSource,
  sourceUrl,
} from "@/features/items/ui/components/detail/item-page-header";
import type {
  ItemMode,
  ItemOrigin,
} from "@/features/items/ui/components/detail/item-page-header";
import {
  ItemPageLayout,
  ReadingColumn,
  ResponsiveInspector,
  useInspectorState,
} from "@/features/items/ui/components/detail/item-page-layout";
import {
  ItemPath,
  SpaceSwatch,
} from "@/features/items/ui/components/detail/item-path";
import {
  Colophon,
  CollectionNeighbours,
  RecordHeader,
  RelatedItems,
} from "@/features/items/ui/components/detail/item-record";
import { isFilePage } from "@/features/items/ui/components/detail/item-record-fields";
import {
  TemplatePreview,
  TemplateTypeHint,
} from "@/features/items/ui/components/detail/template-preview";
import { preloadSharedEditor } from "@/features/items/ui/components/editor/shared-editor";
import { UnarchiveItemButton } from "@/features/items/ui/components/unarchive-item-button";
import { MixedTemplateForm } from "@/features/items/ui/forms/mixed-template-form";
import { TemplateFillForm } from "@/features/items/ui/forms/template-fill-form";
import { TemplateItemDrafts } from "@/features/items/ui/forms/template-item-drafts";
import { rpcQuery } from "@/lib/orpc/query";
import { usePageTitle } from "@/lib/page-title";
import { preloadable } from "@/lib/preloadable";
import { cn } from "@/lib/utils";

const [EditItemForm, preloadEditItem] = preloadable(async () => {
  const [{ EditItemForm: Form }] = await Promise.all([
    import("@/features/items/ui/forms/edit-item-form"),
    preloadSharedEditor(),
  ]);
  return { default: Form };
});

const ArchivedItemNotice = ({
  detail,
  origin,
  refreshing,
}: {
  detail: ItemDetail;
  origin?: ItemOrigin;
  refreshing: boolean;
}) => {
  if (detail.lifecycle !== "archived") {
    return null;
  }
  const [first] = detail.memberships;
  const destination = itemCollection(detail, origin)?.path ?? first?.path;
  return (
    <section
      aria-label="Archived Item"
      className="flex w-full max-w-[720px] flex-wrap items-start gap-3 rounded-md border border-border bg-card px-4 py-3.5 text-body-sm"
    >
      <Archive
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
      />
      <div className="min-w-48 flex-1 space-y-1.5">
        <p className="font-medium">Archived · hidden from lists and Inbox</p>
        <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
          Unarchive returns to
          {destination === undefined ? (
            " Inbox"
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <SpaceSwatch path={destination} />
              <ItemPath path={destination} />
            </span>
          )}
        </p>
        <p className="text-muted-foreground">
          Content, Relationships and files are kept.
        </p>
      </div>
      <UnarchiveItemButton id={detail.id} refreshing={refreshing} compact />
    </section>
  );
};

const ItemRecordTitle = ({
  detail,
  origin,
  filesOnly,
  fileFocused,
}: {
  detail: ItemDetail;
  origin?: ItemOrigin;
  filesOnly: boolean;
  fileFocused: boolean;
}) => {
  if (fileFocused) {
    return <h1 className="sr-only">{detail.title}</h1>;
  }
  return filesOnly ? (
    <>
      <FileRecordHeader detail={detail} />
      <FirstChangeNote detail={detail} />
    </>
  ) : (
    <RecordHeader
      detail={detail}
      origin={origin}
      byline={
        detail.origin === "user" ? undefined : <AgentByline detail={detail} />
      }
    />
  );
};

const ItemContent = ({
  detail,
  hidden,
  filesOnly,
}: {
  detail: ItemDetail;
  hidden: ReadonlySet<string>;
  filesOnly: boolean;
}) =>
  filesOnly ? null : (
    <section
      aria-label="Content"
      data-item-document=""
      className={cn(
        "w-full",
        // A file that can't be previewed sits close to its header (Paper 17.4).
        isFilePage(detail) && "-mt-4"
      )}
    >
      <h2 className="sr-only">Content</h2>
      <DetailContent
        document={detail.content}
        contribution={detail.agentContributions}
        agentDates={{
          created: detail.createdAt,
          revision: detail.agentRevision,
        }}
        hiddenFiles={hidden}
      />
    </section>
  );

const ItemRelationships = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) =>
  (Boolean(detail.skill) || isFilePage(detail)) &&
  detail.relationships.length === 0 ? null : (
    <RelatedItems detail={detail} refreshing={refreshing} />
  );

// A file page ends with its file; everything else closes with its record.
const ItemColophon = ({
  detail,
  onHistory,
}: {
  detail: ItemDetail;
  onHistory: () => void;
}) =>
  isFilePage(detail) ? null : (
    <div className={cn("w-full", detail.skill && "mt-20")}>
      <Colophon detail={detail} onHistory={onHistory} />
    </div>
  );

const ItemPreviewActions = ({
  detail,
  tree,
}: {
  detail: ItemDetail;
  tree: StoredFile[];
}) => {
  if (tree.length > 0) {
    return (
      <>
        <span className="hidden shrink-0 text-label text-muted-foreground lg:block">
          {tree.length} {tree.length === 1 ? "file" : "files"}
          {tree.some((file) => file.type === "image") &&
            ` · ${formatBytes(tree.reduce((bytes, file) => bytes + file.attrs.size, 0))}`}
        </span>
        <DownloadPackage itemId={detail.id} title={detail.title} primary />
      </>
    );
  }
  const url = sourceUrl(detail);
  const files = assetReferences(detail.content);
  const imageLed =
    codeBlocks(detail).length === 0 &&
    files.length > 0 &&
    files.every(({ mediaType }) => mediaType.startsWith("image/"));
  return (
    <>
      <span className="hidden lg:contents">
        {url !== undefined && <OpenSource url={url} />}
        {!imageLed && !isFilePage(detail) && (
          <DownloadOriginal detail={detail} />
        )}
      </span>
      {detail.lifecycle !== "trashed" && detail.templates !== undefined && (
        <MixedTemplateForm
          key={`${detail.id}:${detail.revision}`}
          detail={detail}
        />
      )}
      <CopyForAgent detail={detail} primary={!imageLed} />
      {imageLed && (
        <span className="hidden lg:contents">
          <DownloadOriginal detail={detail} primary />
        </span>
      )}
    </>
  );
};

const ItemFileInspector = ({
  detail,
  refreshing,
  tab,
  onTabChange,
  onClose,
  filesOnly,
  files,
  tree,
  onHistory,
  onAddNote,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  onClose: () => void;
  filesOnly: boolean;
  files: StoredFile[];
  tree: ReactNode;
  onHistory: () => void;
  onAddNote?: () => void;
}) => (
  <ItemInspector
    detail={detail}
    onAddNote={onAddNote}
    refreshing={refreshing}
    tab={tab}
    onTabChange={onTabChange}
    onClose={onClose}
    details={
      filesOnly ? (
        <FileInspectorDetails
          detail={detail}
          tree={tree}
          onHistory={onHistory}
        />
      ) : undefined
    }
    storedFiles={
      !filesOnly && files.length > 0 ? (
        <StoredFiles
          detail={detail}
          tree={tree}
          treeAssetIds={new Set(files.map(({ attrs }) => attrs.assetId))}
        />
      ) : undefined
    }
  />
);

interface ItemDetailViewProps {
  itemId: string;
  startInEdit?: boolean;
  // The stored image shown in the viewer; it has its own history entry.
  imageId?: string;
  // The Collection the page was opened from: it leads the path and pages
  // through that Collection's Items.
  origin?: ItemOrigin;
}

const ItemPage = ({
  itemId,
  startInEdit = false,
  imageId,
  origin,
}: ItemDetailViewProps) => {
  const {
    data: detail,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(
    rpcQuery.items.detail.queryOptions({ input: { id: itemId } })
  );
  const [mode, setMode] = useState<ItemMode | "pending-edit">(
    startInEdit ? "pending-edit" : "preview"
  );
  const hydrated = useHydrated();
  const navigate = useNavigate();
  // Dropped as soon as it is read, so neither a refresh nor Back reopens Edit.
  useEffect(() => {
    if (startInEdit) {
      void preloadEditItem();
      navigate({
        to: ".",
        search: (previous) => ({ ...previous, edit: undefined }),
        replace: true,
        resetScroll: false,
      }).catch(noop);
    }
  }, [navigate, startInEdit]);
  const inspector = useInspectorState();
  const [initialEditField, setInitialEditField] = useState<"title" | "notes">(
    "title"
  );
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [tab, setTab] = useState<InspectorTab>("details");
  const router = useRouter();
  const viewing = assetReferences(detail.content).find(
    ({ assetId }) => assetId === imageId
  );
  const openedViewer = useRef(false);
  const returning = useRef<string | null>(null);
  useEffect(() => {
    if (imageId !== undefined) {
      returning.current = imageId;
    }
  }, [imageId]);
  usePageTitle(detail.title);
  const openViewer = (image: ViewedImage) => {
    openedViewer.current = true;
    navigate({
      to: ".",
      search: (previous) => ({ ...previous, image: image.assetId }),
      resetScroll: false,
    }).catch(noop);
  };
  const closeViewer = () => {
    if (openedViewer.current) {
      router.history.back();
      return;
    }
    // Opened by its own link: there is no page to go back to.
    navigate({
      to: ".",
      search: (previous) => ({ ...previous, image: undefined }),
      replace: true,
      resetScroll: false,
    }).catch(noop);
  };
  const editable = detail.lifecycle !== "trashed";
  if (mode === "pending-edit") {
    if (isRefetchError || !editable) {
      setMode("preview");
    } else if (hydrated && !isFetching) {
      setMode("edit");
    }
  }
  const chooseMode = (next: ItemMode, field: "title" | "notes" = "title") => {
    if (next === "edit") {
      setInitialEditField(field);
      if (field === "notes") {
        inspector.handleOpenChange(true);
      }
      void preloadEditItem();
    }
    setMode(next === "edit" ? "pending-edit" : next);
  };
  if (mode === "edit") {
    return (
      <Suspense fallback={<p className="p-6">Loading Item editor…</p>}>
        <RegionCommentItemContext value={detail}>
          <EditItemForm
            key={itemId}
            detail={detail}
            origin={origin}
            inspectorState={{
              ...inspector,
              dockedOpen: inspector.docked && inspector.dockedOpen,
            }}
            initialField={initialEditField}
            onClose={() => {
              setMode("preview");
              keepPageFocus();
            }}
          />
        </RegionCommentItemContext>
      </Suspense>
    );
  }
  if (isRefetchError) {
    return (
      <RetryAlert
        message="Unable to refresh Item."
        pending={isFetching}
        onRetry={() => {
          void refetch();
        }}
      >
        <Link to="/" className="text-sm underline">
          Back to Library
        </Link>
      </RetryAlert>
    );
  }
  if (viewing !== undefined) {
    return (
      <RegionCommentItemContext value={detail}>
        <ImageViewer
          key={viewing.assetId}
          detail={detail}
          image={viewing}
          origin={origin}
          onClose={closeViewer}
        />
      </RegionCommentItemContext>
    );
  }
  const { tree, filesOnly, storedPreviews, hidden } = readingFiles(detail);

  const selected = tree.find((file) => fileKey(file) === selectedFile);
  const activeFile =
    selected?.attrs.assetId === detail.skill?.entryAssetId
      ? undefined
      : selected;
  const root = commonFileFolder(tree);
  const fileFocused = filesOnly && activeFile !== undefined;
  const selectFile = (key: string | null) => {
    setSelectedFile(key);
    if (!inspector.docked) {
      inspector.handleOpenChange(false);
    }
  };
  const openHistory = () => {
    inspector.handleOpenChange(true);
    setTab("history");
  };
  const openFileLink = (file: StoredFile, href: string) => {
    const match = resolveStoredFileLink(tree, file, href);
    return match === null
      ? undefined
      : () => {
          selectFile(fileKey(match));
        };
  };
  const [template] = detail.templates ?? [];
  const inline = editable && template?.blockIndex === null;
  const render = (slots?: {
    actions: ReactNode;
    status: ReactNode;
    content: ReactNode;
  }) => {
    const header = (
      <>
        <ItemHeaderPath
          detail={detail}
          origin={origin}
          stepper={!filesOnly}
          title={fileFocused ? detail.title : undefined}
        />
        {editable && (
          <ModeSwitch
            mode={mode === "pending-edit" ? "edit" : "preview"}
            onModeChange={chooseMode}
            onIntent={() => {
              void preloadEditItem();
            }}
          />
        )}
        <div className="flex flex-1 basis-0 items-center justify-end gap-2">
          {slots?.actions ?? (
            <ItemPreviewActions detail={detail} tree={filesOnly ? tree : []} />
          )}
          <HeaderDivider />
          <InspectorToggle
            everywhere
            open={inspector.open}
            onOpenChange={inspector.handleOpenChange}
          />
          {editable && (
            <ItemMoreMenu
              detail={detail}
              refreshing={isFetching}
              onOrganize={() => {
                setTab("organize");
                inspector.handleOpenChange(true);
              }}
            />
          )}
        </div>
      </>
    );
    return (
      <RegionCommentItemContext value={detail}>
        <ImageViewerContext value={openViewer}>
          <ImageViewerReturnContext value={returning}>
            <ItemPageLayout
              header={header}
              readingLabel="Item"
              inspector={
                <ResponsiveInspector state={inspector} label="Inspector">
                  <ItemFileInspector
                    detail={detail}
                    refreshing={isFetching}
                    tab={tab}
                    onTabChange={setTab}
                    filesOnly={filesOnly}
                    files={tree}
                    tree={
                      <FileTree
                        files={tree}
                        title={detail.title}
                        selected={selected ? fileKey(selected) : null}
                        entryPath={detail.skill?.entryPath}
                        onSelect={selectFile}
                      />
                    }
                    onHistory={openHistory}
                    onAddNote={() => {
                      chooseMode("edit", "notes");
                    }}
                    onClose={() => {
                      inspector.handleOpenChange(false);
                    }}
                  />
                </ResponsiveInspector>
              }
            >
              <ReadingColumn
                className={cn(
                  inline && "gap-10",
                  filesOnly && "mx-auto max-w-[808px] gap-8 px-6 pt-12 lg:px-6"
                )}
              >
                <div
                  className={cn(
                    "flex w-full flex-col gap-5",
                    fileFocused && detail.lifecycle !== "archived" && "contents"
                  )}
                >
                  <ItemRecordTitle
                    detail={detail}
                    origin={origin}
                    filesOnly={filesOnly}
                    fileFocused={fileFocused}
                  />
                  {slots?.status}
                  <ArchivedItemNotice
                    detail={detail}
                    origin={origin}
                    refreshing={isFetching}
                  />
                </div>
                <AssessmentNotices detail={detail} refreshing={isFetching} />
                <TemplateTypeHint detail={detail} />
                {!inline &&
                  detail.templates?.map((target, index, all) => {
                    const title = templateTitle(index, all.length);
                    return (
                      <section
                        key={`${detail.revision}:${target.blockIndex}`}
                        aria-label={title}
                        className="w-full max-w-[848px] space-y-3"
                      >
                        <h2 className="text-title font-semibold">{title}</h2>
                        <Card>
                          <CardContent>
                            <TemplateFillForm target={target} />
                          </CardContent>
                        </Card>
                      </section>
                    );
                  })}
                {slots?.content ?? (
                  <ItemContent
                    detail={detail}
                    hidden={hidden}
                    filesOnly={filesOnly}
                  />
                )}
                {activeFile ? (
                  <FilePreview
                    key={fileKey(activeFile)}
                    file={activeFile}
                    root={root}
                    onOpenLink={(href) => openFileLink(activeFile, href)}
                  />
                ) : (
                  <FileOverview
                    detail={detail}
                    files={tree}
                    filesOnly={filesOnly}
                    previews={storedPreviews}
                    root={root}
                    onSelect={selectFile}
                    onOpenLink={openFileLink}
                  />
                )}
                <ItemRelationships detail={detail} refreshing={isFetching} />
                <ItemColophon detail={detail} onHistory={openHistory} />
                <CollectionNeighbours detail={detail} origin={origin} />
              </ReadingColumn>
            </ItemPageLayout>
          </ImageViewerReturnContext>
        </ImageViewerContext>
      </RegionCommentItemContext>
    );
  };
  return inline ? (
    <TemplatePreview
      key={`${detail.id}:${detail.revision}`}
      detail={detail}
      target={template}
    >
      {render}
    </TemplatePreview>
  ) : (
    render()
  );
};

// The Item page (Paper 05): Preview and Edit modes over one frame, an
// Inspector beside the reading column, and the image viewer.
export const ItemDetailView = (props: ItemDetailViewProps) => (
  <TemplateItemDrafts>
    <DeprecateOfferProvider>
      <ItemPage {...props} />
    </DeprecateOfferProvider>
  </TemplateItemDrafts>
);

export const ItemDetailError = () => {
  const router = useRouter();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Unable to load Item</h1>
      <Button
        onClick={() => {
          void router.invalidate();
        }}
      >
        Retry
      </Button>
      <Link to="/" className="ml-3 text-sm underline">
        Back to Library
      </Link>
    </div>
  );
};
