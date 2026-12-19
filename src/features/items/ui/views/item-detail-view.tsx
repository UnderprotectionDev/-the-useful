import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Archive } from "lucide-react";
import { lazy, Suspense, useRef, useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { codeBlocks } from "@/features/items/content/agent-context";
import { assetReferences } from "@/features/items/content/serialization";
import { templateTitle } from "@/features/items/content/templates";
import type { ItemDetail } from "@/features/items/schemas";
import { DownloadPackage } from "@/features/items/ui/components/content/detail-actions";
import {
  DetailContent,
  FileContent,
  readingFiles,
} from "@/features/items/ui/components/content/detail-content";
import { FileTree } from "@/features/items/ui/components/content/file-tree";
import {
  ImageViewerContext,
  ImageViewerReturnContext,
  RegionCommentItemContext,
} from "@/features/items/ui/components/content/stored-image";
import type { ViewedImage } from "@/features/items/ui/components/content/stored-image";
import { ImageViewer } from "@/features/items/ui/components/detail/image-viewer";
import { AssessmentNotices } from "@/features/items/ui/components/detail/item-assessment";
import { ItemInspector } from "@/features/items/ui/components/detail/item-inspector";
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
import { UnarchiveItemButton } from "@/features/items/ui/components/unarchive-item-button";
import { TemplateFillForm } from "@/features/items/ui/forms/template-fill-form";
import { rpcQuery } from "@/lib/orpc/query";

const EditItemForm = lazy(async () => {
  const { EditItemForm: Form } =
    await import("@/features/items/ui/forms/edit-item-form");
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

// The Item page (Paper 05): Preview and Edit modes over one frame, an
// Inspector beside the reading column, and the image viewer.
export const ItemDetailView = ({
  itemId,
  origin,
}: {
  itemId: string;
  // The Collection the page was opened from: it leads the path and pages
  // through that Collection's Items.
  origin?: ItemOrigin;
}) => {
  const {
    data: detail,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(
    rpcQuery.items.detail.queryOptions({ input: { id: itemId } })
  );
  const [mode, setMode] = useState<ItemMode>("preview");
  const inspector = useInspectorState();
  const [tab, setTab] = useState<InspectorTab>("details");
  const [viewing, setViewing] = useState<ViewedImage | null>(null);
  const returning = useRef<string | null>(null);
  if (mode === "edit") {
    return (
      <Suspense fallback={<p className="p-6">Loading Item editor…</p>}>
        <EditItemForm
          key={itemId}
          detail={detail}
          origin={origin}
          inspectorOpen={inspector.dockedOpen}
          onInspectorChange={inspector.handleDockedOpenChange}
          onClose={() => {
            setMode("preview");
          }}
        />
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
  if (viewing !== null) {
    return (
      <RegionCommentItemContext value={detail}>
        <ImageViewer
          key={viewing.assetId}
          detail={detail}
          image={viewing}
          origin={origin}
          onClose={() => {
            returning.current = viewing.assetId;
            setViewing(null);
          }}
        />
      </RegionCommentItemContext>
    );
  }
  const { tree, filesOnly, storedPreviews, hidden } = readingFiles(detail);
  const url = sourceUrl(detail);
  // An image Reference without code leads with its original (Paper 05.1).
  const imageLed =
    codeBlocks(detail).length === 0 &&
    storedPreviews.length + assetReferences(detail.content).length > 0 &&
    assetReferences(detail.content).every(({ mediaType }) =>
      mediaType.startsWith("image/")
    );
  const editable = detail.lifecycle !== "trashed";
  const header = (
    <>
      <ItemHeaderPath detail={detail} origin={origin} />
      {editable && (
        <ModeSwitch
          mode="preview"
          disabled={isFetching}
          onModeChange={setMode}
        />
      )}
      <div className="flex flex-1 basis-0 items-center justify-end gap-2">
        {/* Below `lg` the Inspector's Source and Stored files carry these. */}
        <span className="hidden lg:contents">
          {url !== undefined && <OpenSource url={url} />}
          {!imageLed && <DownloadOriginal detail={detail} />}
        </span>
        <CopyForAgent detail={detail} primary={!imageLed} />
        {imageLed && (
          <span className="hidden lg:contents">
            <DownloadOriginal detail={detail} primary />
          </span>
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
      <ImageViewerContext value={setViewing}>
        <ImageViewerReturnContext value={returning}>
          <ItemPageLayout
            header={header}
            readingLabel="Item"
            inspector={
              <ResponsiveInspector state={inspector} label="Inspector">
                <ItemInspector
                  detail={detail}
                  refreshing={isFetching}
                  tab={tab}
                  onTabChange={setTab}
                  onClose={() => {
                    inspector.handleOpenChange(false);
                  }}
                />
              </ResponsiveInspector>
            }
          >
            <ReadingColumn>
              <div className="flex w-full flex-col gap-5">
                <RecordHeader detail={detail} origin={origin} />
                <ArchivedItemNotice
                  detail={detail}
                  origin={origin}
                  refreshing={isFetching}
                />
              </div>
              <AssessmentNotices detail={detail} />
              {detail.templates?.map((target) => {
                const title = templateTitle(target.blockIndex);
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
              {storedPreviews.length > 0 && (
                <section
                  aria-label="Stored preview"
                  className="flex w-full flex-col gap-8"
                >
                  <h2 className="sr-only">Stored preview</h2>
                  {storedPreviews.map((image, index) => (
                    <FileContent
                      key={`${image.attrs.assetId}:${index}`}
                      node={image}
                    />
                  ))}
                </section>
              )}
              {filesOnly && tree.length > 0 && (
                <div className="w-full max-w-[848px]">
                  <FileTree
                    files={tree}
                    entryPath={detail.skill?.entryPath}
                    actions={
                      <DownloadPackage
                        itemId={detail.id}
                        title={detail.title}
                      />
                    }
                  />
                </div>
              )}
              {!filesOnly && (
                <section
                  aria-label="Content"
                  data-item-document=""
                  className="w-full"
                >
                  <h2 className="sr-only">Content</h2>
                  <DetailContent
                    document={detail.content}
                    contribution={detail.agentContributions}
                    hiddenFiles={hidden}
                  />
                </section>
              )}
              {!filesOnly && tree.length > 0 && (
                <div className="w-full max-w-[848px]">
                  <FileTree
                    files={tree}
                    entryPath={detail.skill?.entryPath}
                    actions={
                      <DownloadPackage
                        itemId={detail.id}
                        title={detail.title}
                      />
                    }
                  />
                </div>
              )}
              <RelatedItems detail={detail} refreshing={isFetching} />
              <Colophon
                detail={detail}
                onHistory={() => {
                  inspector.handleOpenChange(true);
                  setTab("history");
                }}
              />
              <CollectionNeighbours detail={detail} origin={origin} />
            </ReadingColumn>
          </ItemPageLayout>
        </ImageViewerReturnContext>
      </ImageViewerContext>
    </RegionCommentItemContext>
  );
};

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
