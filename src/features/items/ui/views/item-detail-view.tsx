import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  CollectionBreadcrumb,
  MembershipPanel,
} from "@/features/collections/public";
import { contentFilePresentation } from "@/features/items/content/serialization";
import { templateTitle } from "@/features/items/content/templates";
import type { ItemDetail } from "@/features/items/schemas";
import { ArchiveItemDialog } from "@/features/items/ui/components/archive-item-dialog";
import { CollectionItemPager } from "@/features/items/ui/components/collection-item-pager";
import { DownloadPackage } from "@/features/items/ui/components/content/detail-actions";
import {
  DetailContent,
  FileContent,
} from "@/features/items/ui/components/content/detail-content";
import { FileTree } from "@/features/items/ui/components/content/file-tree";
import { RegionCommentItemContext } from "@/features/items/ui/components/content/stored-image";
import { DetailProperties } from "@/features/items/ui/components/detail-properties";
import { itemMeta } from "@/features/items/ui/components/item-dialog";
import { ItemPin } from "@/features/items/ui/components/item-pin";
import { RelationshipsPanel } from "@/features/items/ui/components/relationships-panel";
import { TrashItemDialog } from "@/features/items/ui/components/trash-item-dialog";
import { UnarchiveItemButton } from "@/features/items/ui/components/unarchive-item-button";
import { TemplateFillForm } from "@/features/items/ui/forms/template-fill-form";
import { rpcQuery } from "@/lib/orpc/query";

const EditItemForm = lazy(async () => {
  const { EditItemForm: Form } =
    await import("@/features/items/ui/forms/edit-item-form");
  return { default: Form };
});

const ItemBadges = ({
  lifecycle,
  skill,
}: Pick<ItemDetail, "lifecycle" | "skill">) => (
  <>
    {skill && <Badge variant="secondary">Skill</Badge>}
    {lifecycle === "archived" && <Badge variant="secondary">Archived</Badge>}
  </>
);

// The path above the title: the Collection the Item was opened from, else its
// first Membership; an unfiled Item sits in Inbox (or Archive).
const ItemBreadcrumb = ({
  detail,
  originCollectionId,
}: {
  detail: Pick<ItemDetail, "memberships" | "lifecycle">;
  originCollectionId?: string;
}) => {
  const { data: collections } = useQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const currentId =
    originCollectionId ?? detail.memberships.at(0)?.collectionId;
  const current = collections?.find((entry) => entry.id === currentId);
  if (collections && current) {
    return (
      <CollectionBreadcrumb
        collections={collections}
        current={current}
        includeCurrent
      />
    );
  }
  if (detail.memberships.length > 0) {
    return null;
  }
  const archived = detail.lifecycle === "archived";
  return (
    <Breadcrumb>
      <BreadcrumbList className="gap-2 text-body-sm">
        <BreadcrumbItem>
          <BreadcrumbLink
            className="inline-flex items-center gap-2"
            render={<Link to={archived ? "/archive" : "/inbox"} />}
          >
            <span
              aria-hidden="true"
              className="inline-block size-2 rounded-xs bg-subtle-foreground"
            />
            {archived ? "Archive" : "Inbox"}
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className="text-subtle-foreground/60">
          /
        </BreadcrumbSeparator>
      </BreadcrumbList>
    </Breadcrumb>
  );
};

interface ItemOrigin {
  collectionId: string;
  // The Collection browse page the Item sits on.
  page: number;
}

// Path above the title, Pin beside it; "1 of 58 in Mobile apps" and the
// Item actions on the right (Paper 00.1 · Item as page).
const ItemPageHeader = ({
  detail,
  origin,
  refreshing,
  onEdit,
}: {
  detail: ItemDetail;
  origin?: ItemOrigin;
  refreshing: boolean;
  onEdit: () => void;
}) => (
  <header className="flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
    <div className="min-w-0 space-y-1.5">
      <ItemBreadcrumb
        detail={detail}
        originCollectionId={origin?.collectionId}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1
          tabIndex={-1}
          className="min-w-0 text-h2 font-bold tracking-h2 wrap-anywhere"
        >
          {detail.title}
        </h1>
        <ItemBadges lifecycle={detail.lifecycle} skill={detail.skill} />
        {detail.lifecycle !== "trashed" && <ItemPin id={detail.id} />}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {origin && (
        <CollectionItemPager
          collectionId={origin.collectionId}
          page={origin.page}
          itemId={detail.id}
        />
      )}
      {detail.lifecycle !== "trashed" && (
        <Button variant="outline" disabled={refreshing} onClick={onEdit}>
          Edit Item
        </Button>
      )}
      {detail.lifecycle === "active" && (
        <ArchiveItemDialog
          id={detail.id}
          title={detail.title}
          refreshing={refreshing}
        />
      )}
      {detail.lifecycle === "archived" && (
        <UnarchiveItemButton id={detail.id} refreshing={refreshing} />
      )}
      <TrashItemDialog
        id={detail.id}
        title={detail.title}
        refreshing={refreshing}
      />
    </div>
  </header>
);

// Type chip, Source host and saved date, then the description (right column).
const ItemSummary = ({
  detail,
}: {
  detail: Pick<
    ItemDetail,
    "itemType" | "sources" | "createdAt" | "description"
  >;
}) => (
  <>
    <div className="flex flex-wrap items-center gap-2">
      {detail.itemType !== null && (
        <span className="flex h-[22px] items-center rounded-full border bg-secondary px-2 text-caption text-sidebar-foreground">
          {detail.itemType}
        </span>
      )}
      <span className="text-[12px] leading-4 text-subtle-foreground">
        {itemMeta(detail)}
      </span>
    </div>
    {detail.description !== null && detail.description !== "" && (
      <p className="text-body wrap-break-word whitespace-pre-wrap text-sidebar-foreground">
        {detail.description}
      </p>
    )}
  </>
);

export const ItemDetailView = ({
  itemId,
  origin,
}: {
  itemId: string;
  // The Collection the page was opened from: it leads the breadcrumb and
  // pages through that Collection's Items.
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
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <Suspense fallback={<p>Loading Item editor…</p>}>
        <EditItemForm
          key={itemId}
          detail={detail}
          onClose={() => {
            setEditing(false);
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
  const { files, filesOnly, storedPreviews } = contentFilePresentation(
    detail.content,
    detail.itemType === "Reusable Part",
    detail.agentContributions?.contentBlocks.length ?? 0
  );
  const showFileTree = files.length > 0;
  return (
    <article className="space-y-6">
      <ItemPageHeader
        detail={detail}
        origin={origin}
        refreshing={isFetching}
        onEdit={() => {
          setEditing(true);
        }}
      />
      <RegionCommentItemContext value={detail}>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-6">
            {detail.templates?.map((target) => {
              const title = templateTitle(target.blockIndex);
              return (
                <section
                  key={`${detail.revision}:${target.blockIndex}`}
                  aria-label={title}
                  className="space-y-3"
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
              <section aria-label="Stored preview" className="space-y-3">
                <h2 className="text-title font-semibold">Stored preview</h2>
                {storedPreviews.map((image, index) => (
                  <FileContent
                    key={`${image.attrs.assetId}:${index}`}
                    node={image}
                  />
                ))}
              </section>
            )}
            {showFileTree && (
              <FileTree
                files={files}
                entryPath={detail.skill?.entryPath}
                actions={
                  <DownloadPackage itemId={detail.id} title={detail.title} />
                }
              />
            )}
            {!filesOnly && (
              <section aria-label="Content" className="space-y-3">
                <h2 className="sr-only">Content</h2>
                <Card className="min-w-0 rounded-lg">
                  <CardContent>
                    <DetailContent
                      document={detail.content}
                      contribution={detail.agentContributions}
                    />
                  </CardContent>
                </Card>
              </section>
            )}
          </div>
          <aside
            aria-label="Item organization and properties"
            className="min-w-0 space-y-4"
          >
            <ItemSummary detail={detail} />
            <MembershipPanel
              itemId={detail.id}
              memberships={detail.memberships}
              refreshing={isFetching}
            />
            <RelationshipsPanel
              itemId={detail.id}
              itemTitle={detail.title}
              relationships={detail.relationships}
              refreshing={isFetching}
            />
            <DetailProperties detail={detail} refreshing={isFetching} />
          </aside>
        </div>
      </RegionCommentItemContext>
    </article>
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
