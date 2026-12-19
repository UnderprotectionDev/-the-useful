import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { Circle, Ellipsis, Folder, LockKeyhole, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  assetNodes,
  DetailContent,
  DetailProperties,
  HistoryTab,
  StancePill,
  ValidityIcon,
} from "@/features/items/public";
import { validityLabels } from "@/features/items/schemas";
import type {
  PreviousLifecycle,
  TrashedItemDetail,
  TrashedItemSummary,
} from "@/features/items/schemas";
import { PermanentDeleteDialog } from "@/features/trash/ui/components/permanent-delete-dialog";
import { RestoreItemDialog } from "@/features/trash/ui/components/restore-item-dialog";
import {
  RemovedMemberships,
  RestoreLifecycle,
  RestorePath,
} from "@/features/trash/ui/components/trash-item-summary";
import { rpcQuery } from "@/lib/orpc/query";

const TrashDetails = ({
  detail,
  refreshing,
  summary,
  was,
}: {
  detail: TrashedItemDetail;
  refreshing: boolean;
  summary?: TrashedItemSummary;
  was?: PreviousLifecycle;
}) => {
  const hydrated = useHydrated();
  const [deleting, setDeleting] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const files = new Set(
    assetNodes(detail.content).map(({ attrs }) => attrs.assetId)
  ).size;
  const facts = [
    detail.relationships.length > 0 &&
      `${detail.relationships.length} ${detail.relationships.length === 1 ? "Relationship" : "Relationships"}`,
    files > 0 && `${files} ${files === 1 ? "file" : "files"}`,
    detail.tags.length > 0 && `tags ${detail.tags.join(", ")}`,
    detail.notes !== "" && "your note",
  ].filter(Boolean);
  return (
    <>
      <section className="space-y-2.5 border-b border-divider px-5 py-4">
        <h1
          tabIndex={-1}
          className="text-title font-semibold tracking-title wrap-anywhere"
        >
          {detail.title}
        </h1>
        <p className="flex items-center gap-1.5 text-label text-muted-foreground">
          <Trash2 aria-hidden="true" className="size-3.5" />
          In Trash{detail.itemType ? ` · ${detail.itemType}` : ""}
        </p>
        <div
          aria-label="Item status"
          className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground [&_svg]:size-3.5"
        >
          {detail.stance !== "unspecified" && (
            <StancePill stance={detail.stance} />
          )}
          <span className="flex items-center gap-1">
            <Circle aria-hidden="true" />
            {detail.maturity === "reviewed" ? "Reviewed" : "Raw"}
          </span>
          {detail.validity !== "unspecified" && (
            <span className="flex items-center gap-1">
              <ValidityIcon validity={detail.validity} />
              {validityLabels[detail.validity]}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <RestoreItemDialog
            detail={detail}
            summary={summary}
            refreshing={refreshing}
          />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  ref={menuRef}
                  variant="outline"
                  size="icon"
                  aria-label="More Trash actions"
                  disabled={!hydrated || refreshing}
                />
              }
            >
              <Ellipsis aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem
                variant="destructive"
                onClick={() => {
                  setDeleting(true);
                }}
              >
                <Trash2 aria-hidden="true" /> Delete permanently…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <PermanentDeleteDialog
            detail={detail}
            summary={summary}
            refreshing={refreshing}
            control={{
              open: deleting,
              onOpenChange: setDeleting,
              trigger: menuRef,
            }}
            was={was}
          />
        </div>
      </section>
      <section
        aria-label="Content"
        className="space-y-2 border-b border-divider px-5 py-4"
      >
        <h3 className="text-label text-subtle-foreground">Preview</h3>
        <div className="text-body [&_blockquote]:rounded-md [&_blockquote]:border [&_blockquote]:border-border [&_blockquote]:bg-accent [&_blockquote]:px-3 [&_blockquote]:py-2 [&_blockquote_p]:font-medium [&_blockquote+p]:mt-0 [&_p]:leading-[22px]">
          <DetailContent
            document={detail.content}
            contribution={detail.agentContributions}
          />
        </div>
      </section>
      <section className="space-y-2.5 border-b border-divider px-5 py-4 text-label">
        <h3 className="text-subtle-foreground">After Restore</h3>
        <div className="flex gap-2">
          <span className="w-24 shrink-0 text-subtle-foreground">
            Lifecycle
          </span>
          <RestoreLifecycle lifecycle={detail.previousLifecycle} />
        </div>
        {detail.memberships.length > 0 ? (
          <ul className="space-y-2 pl-2">
            {detail.memberships.map(({ collectionId, path }) => (
              <li key={collectionId} className="flex items-center gap-2">
                <Folder
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
                <RestorePath path={path} />
                <span className="ml-auto text-caption text-subtle-foreground">
                  Returns
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {detail.previousLifecycle === "archived" ? "Archive" : "Inbox"} · No
            Memberships.
          </p>
        )}
        <RemovedMemberships memberships={detail.removedMemberships} />
        <p className="text-muted-foreground">
          Deleted Collections are not recreated.
        </p>
        {facts.length > 0 && (
          <div className="mt-2.5 flex gap-2 border-t border-divider pt-2.5">
            <span className="w-24 shrink-0 text-subtle-foreground">
              Kept with it
            </span>
            <p className="wrap-anywhere">{facts.join(", ")}</p>
          </div>
        )}
      </section>
      <p className="flex gap-3 px-5 py-4 text-label text-muted-foreground">
        <LockKeyhole aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        Read-only in Trash. Agents can’t see this Item here.
      </p>
    </>
  );
};

export const TrashedItemView = ({
  itemId,
  was,
  summary,
}: {
  itemId: string;
  was?: PreviousLifecycle;
  summary?: TrashedItemSummary;
}) => {
  const {
    data: detail,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(
    rpcQuery.items.trashedDetail.queryOptions({ input: { id: itemId } })
  );
  return (
    <aside
      aria-label="Trashed Item details"
      className="min-w-0 flex-1 border-l border-divider lg:w-[388px] lg:flex-none"
    >
      <Tabs defaultValue="details" className="h-full gap-0">
        <div className="flex shrink-0 items-center justify-between border-b border-divider px-5">
          <TabsList
            variant="line"
            aria-label="Trashed Item inspector"
            className="gap-5 border-0 px-0 pt-0"
          >
            <TabsTrigger value="details" className="h-12 pb-0">
              Details
            </TabsTrigger>
            <TabsTrigger value="history" className="h-12 pb-0">
              History
            </TabsTrigger>
          </TabsList>
          <Link
            to="/trash"
            search={{ was }}
            aria-label="Close Trashed Item"
            className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
          >
            <X aria-hidden="true" />
          </Link>
        </div>
        {isRefetchError ? (
          <RetryAlert
            message="Unable to refresh Trashed Item."
            pending={isFetching}
            onRetry={() => {
              void refetch();
            }}
          />
        ) : (
          <>
            <TabsContent value="details" className="min-h-0">
              <ScrollArea className="h-full">
                <TrashDetails
                  detail={detail}
                  summary={summary}
                  refreshing={isFetching}
                  was={was}
                />
              </ScrollArea>
            </TabsContent>
            <TabsContent value="history" className="min-h-0">
              <ScrollArea className="h-full">
                <HistoryTab detail={detail} />
                <div className="space-y-3 p-5">
                  {detail.relationships.length > 0 && (
                    <section
                      aria-label="Relationships"
                      className="space-y-2 text-label"
                    >
                      <h3 className="text-subtle-foreground">Relationships</h3>
                      <ul className="space-y-1">
                        {detail.relationships.map(
                          ({ sourceItemId, targetItemId, type, otherItem }) => (
                            <li
                              key={`${sourceItemId}:${targetItemId}:${type}`}
                              className="wrap-anywhere"
                            >
                              <span className="text-muted-foreground">
                                {type}
                              </span>{" "}
                              {otherItem.title}
                            </li>
                          )
                        )}
                      </ul>
                    </section>
                  )}
                  <DetailProperties detail={detail} />
                </div>
              </ScrollArea>
            </TabsContent>
          </>
        )}
      </Tabs>
    </aside>
  );
};
