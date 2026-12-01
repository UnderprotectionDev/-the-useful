import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
        <h2 className="text-xl font-semibold tracking-tight">Spaces</h2>
        <Badge variant="outline" className="tabular-nums">
          {count}
        </Badge>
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
    <section className="space-y-5">
      {current ? (
        <>
          <Link to="/" className="text-sm underline">
            Library
          </Link>
          <h1 className="text-3xl font-semibold break-words">{current.name}</h1>
          <p className="text-sm text-muted-foreground">
            {collectionPath(collections, current)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!hydrated} onClick={openAction("create")}>
              New Collection
            </Button>
            <Button
              variant="outline"
              disabled={!hydrated}
              onClick={openAction("rename")}
            >
              Rename
            </Button>
            <Button
              variant="outline"
              disabled={!hydrated}
              onClick={openAction("move")}
            >
              Move
            </Button>
            <DeleteCollectionDialog
              id={current.id}
              path={collectionPath(collections, current)}
            />
          </div>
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
      {current && <CollectionGuidanceSection id={current.id} />}
      {current && <CollectionItems collectionId={current.id} />}
      {current && <h2 className="text-xl font-semibold">Collections</h2>}
      {current ? (
        <CollectionTree collections={collections} parentId={current.id} />
      ) : (
        <SpaceGrid spaces={spaces} collections={collections} />
      )}
      {current &&
        !collections.some((entry) => entry.parentId === current.id) && (
          <p className="text-muted-foreground">No Collections yet.</p>
        )}
    </section>
  );
};
