import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import {
  ArrowLeft,
  FolderOpen,
  FolderPlus,
  Pencil,
  Plus,
  Move,
  Search,
} from "lucide-react";
import { useState } from "react";

import { PageColumns } from "@/components/layout/page-columns";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DialogTrigger } from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { collectionPath } from "@/features/collections/hierarchy";
import { CollectionGuidanceSection } from "@/features/collections/ui/components/collection-guidance";
import { CollectionItems } from "@/features/collections/ui/components/collection-items";
import { CollectionTree } from "@/features/collections/ui/components/collection-tree";
import { DeleteCollectionDialog } from "@/features/collections/ui/components/delete-collection-dialog";
import { SpaceGrid } from "@/features/collections/ui/components/space-grid";
import {
  CreateCollectionForm,
  MoveCollectionForm,
  RenameCollectionForm,
} from "@/features/collections/ui/forms/collection-form";
import { rpcQuery } from "@/lib/orpc/query";

type CollectionAction = "create" | "rename" | "move";

const SpacesHeader = ({
  count,
  disabled,
  onCreate,
}: {
  count: number;
  disabled: boolean;
  onCreate: () => void;
}) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div className="space-y-1">
      <div className="flex items-center gap-2.5">
        <h2 className="text-title font-semibold">Spaces</h2>
        <span className="font-mono text-mono-sm text-subtle-foreground">
          {count}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        Your top-level Collections.
      </p>
    </div>
    <Button variant="outline" size="lg" disabled={disabled} onClick={onCreate}>
      <Plus aria-hidden="true" />
      New Space
    </Button>
  </div>
);

export const CollectionsView = ({
  collectionId,
}: {
  collectionId?: string;
}) => {
  const hydrated = useHydrated();
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const [action, setAction] = useState<CollectionAction | null>(null);
  const current = collections.find((entry) => entry.id === collectionId);
  const spaces = collections.filter((entry) => entry.parentId === null);
  const children = collections.filter(
    (entry) => entry.parentId === collectionId
  );
  const parent = collections.find((entry) => entry.id === current?.parentId);
  if (collectionId !== undefined && !current) {
    return <p role="alert">Collection not found.</p>;
  }
  const closeForm = () => {
    setAction(null);
  };
  const openAction = (next: CollectionAction) => () => {
    setAction(next);
  };
  return (
    <section className="space-y-6">
      {current ? (
        <>
          {parent && (
            <Link
              to="/collections/$collectionId"
              params={{ collectionId: parent.id }}
              className="inline-flex max-w-full items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
              <span className="wrap-break-word">Back to {parent.name}</span>
            </Link>
          )}
          <PageHeader
            icon={FolderOpen}
            title={current.name}
            description={collectionPath(collections, current)}
            badge={
              <Badge>
                {current.parentId === null ? "Space" : "Collection"}
              </Badge>
            }
            actions={
              <Button
                size="lg"
                disabled={!hydrated}
                onClick={openAction("create")}
              >
                <FolderPlus aria-hidden="true" />
                New Collection
              </Button>
            }
          />
          <Card className="flex-row flex-wrap items-center gap-2 p-2">
            <span className="px-2 text-xs font-medium text-muted-foreground">
              Manage Collection
            </span>
            <DialogTrigger
              nativeButton={false}
              render={
                <Link
                  to="."
                  search={(previous) => ({
                    ...previous,
                    searchModal: { collectionId: current.id },
                  })}
                  resetScroll={false}
                  className={buttonVariants({ variant: "ghost" })}
                />
              }
            >
              <Search aria-hidden="true" />
              Search this Collection
            </DialogTrigger>
            <Button
              variant="ghost"
              disabled={!hydrated}
              onClick={openAction("rename")}
            >
              <Pencil aria-hidden="true" />
              Rename
            </Button>
            <Button
              variant="ghost"
              disabled={!hydrated}
              onClick={openAction("move")}
            >
              <Move aria-hidden="true" />
              Move
            </Button>
            <DeleteCollectionDialog
              id={current.id}
              path={collectionPath(collections, current)}
            />
          </Card>
        </>
      ) : (
        <SpacesHeader
          count={spaces.length}
          disabled={!hydrated}
          onCreate={openAction("create")}
        />
      )}
      {action === "create" && (
        <CreateCollectionForm
          collections={collections}
          current={current}
          onClose={closeForm}
        />
      )}
      {current && action === "rename" && (
        <RenameCollectionForm
          collections={collections}
          current={current}
          onClose={closeForm}
        />
      )}
      {current && action === "move" && (
        <MoveCollectionForm
          collections={collections}
          current={current}
          onClose={closeForm}
        />
      )}
      {current ? (
        <PageColumns>
          <div className="min-w-0 space-y-6">
            <CollectionItems collectionId={current.id} />
            <section aria-label="Collections" className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 className="text-title font-semibold">Collections</h2>
                <Badge className="gap-1.5">
                  <span className="font-mono text-mono-sm text-subtle-foreground">
                    {children.length}
                  </span>
                  direct
                </Badge>
              </div>
              {children.length > 0 ? (
                <Card className="p-3">
                  <CollectionTree
                    collections={children}
                    parentId={current.id}
                    appearance="card"
                  />
                </Card>
              ) : (
                <Empty className="border bg-card py-6">
                  <EmptyHeader>
                    <EmptyMedia
                      variant="icon"
                      className="text-muted-foreground"
                    >
                      <FolderOpen aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>No Collections yet</EmptyTitle>
                    <EmptyDescription>
                      Use New Collection to organize this space further.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </section>
          </div>
          <CollectionGuidanceSection id={current.id} />
        </PageColumns>
      ) : (
        <SpaceGrid spaces={spaces} collections={collections} />
      )}
    </section>
  );
};
