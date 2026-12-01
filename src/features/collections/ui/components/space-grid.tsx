import { Link } from "@tanstack/react-router";
import { ChevronRight, FolderOpen, Layers } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { CollectionSummary } from "@/features/collections/schemas";

import { CollectionTree } from "./collection-tree";

const SpaceCard = ({
  space,
  collections,
}: {
  space: CollectionSummary;
  collections: CollectionSummary[];
}) => {
  const childCount = collections.filter(
    (collection) => collection.parentId === space.id
  ).length;
  return (
    <li className="min-w-0">
      <Card className="h-full gap-0 py-0">
        <CardHeader className="gap-2 p-3 sm:p-4">
          <Link
            to="/collections/$collectionId"
            params={{ collectionId: space.id }}
            className="group flex min-w-0 items-center gap-3 rounded-lg p-1 font-semibold transition-colors outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
              <FolderOpen aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0 flex-1 text-base wrap-break-word group-hover:text-primary">
              {space.name}
            </span>
            <ChevronRight
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground group-hover:text-primary"
            />
          </Link>
          <CardDescription className="px-1">
            {childCount === 0
              ? "No Collections yet"
              : `${childCount} direct ${childCount === 1 ? "Collection" : "Collections"}`}
          </CardDescription>
        </CardHeader>
        {childCount > 0 && (
          <CardContent className="min-w-0 border-t bg-muted/20 px-4 py-3">
            <CollectionTree
              collections={collections}
              parentId={space.id}
              appearance="card"
            />
          </CardContent>
        )}
      </Card>
    </li>
  );
};

export const SpaceGrid = ({
  spaces,
  collections,
}: {
  spaces: CollectionSummary[];
  collections: CollectionSummary[];
}) =>
  spaces.length === 0 ? (
    <Empty className="min-h-56 border bg-card py-10">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-12 text-primary">
          <Layers aria-hidden="true" className="size-6" />
        </EmptyMedia>
        <EmptyTitle>No Spaces yet</EmptyTitle>
        <EmptyDescription>
          Use New Space to start organizing your Library.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : (
    <ul
      aria-label="Spaces"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      {spaces.map((space) => (
        <SpaceCard key={space.id} space={space} collections={collections} />
      ))}
    </ul>
  );
