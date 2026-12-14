import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";

import { PageColumns } from "@/components/layout/page-columns";
import { PageHeader } from "@/components/layout/page-header";
import { RetryAlert } from "@/components/layout/retry-alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  DetailContent,
  DetailProperties,
  PermanentDeleteDialog,
} from "@/features/items/public";
import { previousLifecycleLabels } from "@/features/items/schemas";
import { RestoreItemDialog } from "@/features/trash/ui/components/restore-item-dialog";
import { rpcQuery } from "@/lib/orpc/query";

export const TrashedItemView = ({ itemId }: { itemId: string }) => {
  const {
    data: detail,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(
    rpcQuery.items.trashedDetail.queryOptions({ input: { id: itemId } })
  );
  if (isRefetchError) {
    return (
      <RetryAlert
        message="Unable to refresh Trashed Item."
        pending={isFetching}
        onRetry={() => {
          void refetch();
        }}
      >
        <Link to="/trash" className="text-sm underline">
          Back to Trash
        </Link>
      </RetryAlert>
    );
  }
  return (
    <article className="space-y-6">
      <Link to="/trash" className="text-sm text-link underline">
        Back to Trash
      </Link>
      <PageHeader
        icon={Trash2}
        title={detail.title}
        description={detail.description ?? undefined}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <RestoreItemDialog detail={detail} refreshing={isFetching} />
            <PermanentDeleteDialog
              id={detail.id}
              title={detail.title}
              refreshing={isFetching}
            />
          </div>
        }
        badge={
          <>
            <Badge variant="secondary">Trashed</Badge>
            <Badge>
              Previously {previousLifecycleLabels[detail.previousLifecycle]}
            </Badge>
          </>
        }
      />
      <PageColumns>
        <section aria-label="Content" className="min-w-0 space-y-3">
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
        <aside
          aria-label="Item organization and properties"
          className="min-w-0 space-y-4"
        >
          <Card>
            <CardContent className="space-y-3">
              <h2 className="text-lg font-semibold">Memberships</h2>
              {detail.memberships.length === 0 ? (
                <p className="text-sm text-muted-foreground">No Memberships.</p>
              ) : (
                <ul className="space-y-1 text-sm wrap-anywhere">
                  {detail.memberships.map(({ collectionId, path }) => (
                    <li key={collectionId}>{path}</li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-3">
              <h2 className="text-lg font-semibold">Relationships</h2>
              {detail.relationships.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No Relationships.
                </p>
              ) : (
                <ul className="space-y-2 text-sm wrap-anywhere">
                  {detail.relationships.map(
                    ({ sourceItemId, targetItemId, type, otherItem }) => (
                      <li key={`${sourceItemId}:${targetItemId}:${type}`}>
                        <span className="text-label text-muted-foreground">
                          {type}
                        </span>{" "}
                        {otherItem.title}
                      </li>
                    )
                  )}
                </ul>
              )}
            </CardContent>
          </Card>
          <DetailProperties detail={detail} />
        </aside>
      </PageColumns>
    </article>
  );
};
