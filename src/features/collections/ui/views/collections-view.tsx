import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { CollectionForm } from "@/features/collections/ui/components/collection-form";
import {
  collectionPath,
  CollectionTree,
} from "@/features/collections/ui/components/collection-tree";
import { rpcQuery } from "@/lib/orpc/query";

export const CollectionsView = ({
  collectionId,
}: {
  collectionId?: string;
}) => {
  const hydrated = useHydrated();
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const [action, setAction] = useState<"create" | "rename" | "move" | null>(
    null
  );
  const current = collections.find((entry) => entry.id === collectionId);
  if (collectionId !== undefined && !current) {
    return <p role="alert">Collection not found.</p>;
  }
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
        </>
      ) : (
        <h2 className="text-xl font-semibold">Spaces</h2>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!hydrated}
          onClick={() => {
            setAction("create");
          }}
        >
          {current ? "New Collection" : "New Space"}
        </Button>
        {current && (
          <>
            <Button
              variant="outline"
              disabled={!hydrated}
              onClick={() => {
                setAction("rename");
              }}
            >
              Rename
            </Button>
            <Button
              variant="outline"
              disabled={!hydrated}
              onClick={() => {
                setAction("move");
              }}
            >
              Move
            </Button>
          </>
        )}
      </div>
      {action && (
        <CollectionForm
          key={`${collectionId ?? "root"}-${action}`}
          action={action}
          collections={collections}
          current={current}
          onClose={() => {
            setAction(null);
          }}
        />
      )}
      {current && <h2 className="text-xl font-semibold">Collections</h2>}
      <CollectionTree
        collections={collections}
        parentId={current?.id ?? null}
      />
      {current &&
        !collections.some((entry) => entry.parentId === current.id) && (
          <p className="text-muted-foreground">No Collections yet.</p>
        )}
    </section>
  );
};
