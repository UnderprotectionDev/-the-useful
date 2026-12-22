import { Link } from "@tanstack/react-router";
import { Layers } from "lucide-react";
import { useId } from "react";
import type { CSSProperties } from "react";

import { itemRowLinkClassName } from "@/components/layout/item-row-styles";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { CollectionSummary } from "@/features/collections/schemas";
import { spaceColor } from "@/features/collections/space-color";

interface SpaceCount {
  id: string;
  collections: number;
  items: number;
}

const SpaceCard = ({
  space,
  count,
}: {
  space: CollectionSummary;
  count?: SpaceCount;
}) => {
  const collections = count?.collections ?? 0;
  const items = count?.items ?? 0;
  const descriptionId = useId();
  const ink: CSSProperties & { "--space-ink": string } = {
    "--space-ink": spaceColor(space.name),
  };
  return (
    <li className="min-w-0">
      <Card
        className="group relative min-h-16 min-w-0 flex-row items-center gap-3 rounded-xl p-2 pr-3 ring-0 focus-within:bg-highlight hover:bg-highlight"
        style={ink}
      >
        <span
          aria-hidden="true"
          className="grid h-12 w-16 shrink-0 grid-cols-[1fr_1fr] grid-rows-2 gap-0.5 rounded-lg bg-code/60 p-0.5"
        >
          <span className="row-span-2 rounded-sm bg-(--space-ink)/35" />
          <span className="rounded-xs bg-(--space-ink)" />
          <span className="rounded-xs bg-(--space-ink)/55" />
        </span>
        <span className="min-w-0 space-y-0.5">
          <span className="flex items-center gap-2 text-body-sm font-semibold">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-[2px] bg-(--space-ink)"
            />
            <Link
              to="/collections/$collectionId"
              params={{ collectionId: space.id }}
              aria-describedby={descriptionId}
              className={`${itemRowLinkClassName} truncate`}
            >
              {space.name}
            </Link>
          </span>
          <span
            id={descriptionId}
            className="block truncate text-caption text-muted-foreground"
          >
            {collections} {collections === 1 ? "Collection" : "Collections"} ·{" "}
            {items} {items === 1 ? "Item" : "Items"}
          </span>
        </span>
      </Card>
    </li>
  );
};

export const SpaceGrid = ({
  spaces,
  counts,
}: {
  spaces: CollectionSummary[];
  counts: SpaceCount[];
}) => {
  if (spaces.length === 0) {
    return (
      <Empty className="border bg-card py-6">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Layers aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>No Spaces yet</EmptyTitle>
          <EmptyDescription>
            Use New Space to start organizing your Library.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const byId = new Map(counts.map((entry) => [entry.id, entry]));
  return (
    <ul
      aria-label="Spaces"
      className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
    >
      {spaces.map((space) => (
        <SpaceCard key={space.id} space={space} count={byId.get(space.id)} />
      ))}
    </ul>
  );
};
