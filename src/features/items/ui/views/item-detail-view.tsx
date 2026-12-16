import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { lazy, Suspense, useState } from "react";

import { PageColumns } from "@/components/layout/page-columns";
import { PageHeader } from "@/components/layout/page-header";
import { RetryAlert } from "@/components/layout/retry-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MembershipPanel } from "@/features/collections/public";
import {
  assetNodes,
  isAssetNode,
} from "@/features/items/content/serialization";
import type { ItemDetail } from "@/features/items/schemas";
import { ArchiveItemDialog } from "@/features/items/ui/components/archive-item-dialog";
import { DownloadPackage } from "@/features/items/ui/components/content/detail-actions";
import {
  DetailContent,
  FileContent,
} from "@/features/items/ui/components/content/detail-content";
import { FileTree } from "@/features/items/ui/components/content/file-tree";
import { RegionCommentItemContext } from "@/features/items/ui/components/content/stored-image";
import { DetailProperties } from "@/features/items/ui/components/detail-properties";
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
  itemType,
  lifecycle,
  skill,
}: Pick<ItemDetail, "itemType" | "lifecycle" | "skill">) => (
  <>
    {itemType !== null && (
      <span className="text-label text-muted-foreground">{itemType}</span>
    )}
    {skill && <Badge variant="secondary">Skill</Badge>}
    {lifecycle === "archived" && <Badge variant="secondary">Archived</Badge>}
  </>
);

export const ItemDetailView = ({ itemId }: { itemId: string }) => {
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
  const files = assetNodes(detail.content);
  const showFileTree = files.length > 0;
  const filesOnly =
    showFileTree &&
    (detail.agentContributions?.contentBlocks.length ?? 0) === 0 &&
    detail.content.doc.content.every(isAssetNode) &&
    files.every(({ attrs }) => Boolean(attrs.relativePath));
  const storedPreviews =
    filesOnly && detail.itemType === "Reusable Part"
      ? files.filter((file) => file.type === "image")
      : [];
  return (
    <article className="space-y-6">
      <PageHeader
        icon={FileText}
        title={detail.title}
        description={detail.description ?? undefined}
        badge={
          <ItemBadges
            itemType={detail.itemType}
            lifecycle={detail.lifecycle}
            skill={detail.skill}
          />
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {detail.lifecycle !== "trashed" && (
              <Button
                disabled={isFetching}
                onClick={() => {
                  setEditing(true);
                }}
              >
                Edit Item
              </Button>
            )}

            {detail.lifecycle === "active" && (
              <ArchiveItemDialog
                id={detail.id}
                title={detail.title}
                refreshing={isFetching}
              />
            )}
            {detail.lifecycle === "archived" && (
              <UnarchiveItemButton id={detail.id} refreshing={isFetching} />
            )}
            <TrashItemDialog
              id={detail.id}
              title={detail.title}
              refreshing={isFetching}
            />
          </div>
        }
      />
      <RegionCommentItemContext value={detail}>
        <PageColumns>
          <div className="min-w-0 space-y-6">
            {detail.templates?.map((target) => {
              const title =
                target.blockIndex === null
                  ? "Fill template"
                  : `Fill template · Text ${target.blockIndex + 1}`;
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
                <h2 className="text-title font-semibold">Content</h2>
                <Card className="min-w-0">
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
        </PageColumns>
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
