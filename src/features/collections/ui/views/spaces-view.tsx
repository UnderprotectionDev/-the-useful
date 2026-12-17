import { useSuspenseQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { SpaceGrid } from "@/features/collections/ui/components/space-grid";
import { CreateCollectionForm } from "@/features/collections/ui/forms/collection-form";
import { rpcQuery } from "@/lib/orpc/query";

export const SpacesView = ({
  counts,
}: {
  counts: { id: string; collections: number; items: number }[];
}) => {
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const hydrated = useHydrated();
  const trigger = useRef<HTMLButtonElement>(null);
  const [creating, setCreating] = useState(false);
  const spaces = collections.filter((entry) => entry.parentId === null);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          aria-label="Spaces"
          className="text-[12px] leading-4 text-muted-foreground"
        >
          {spaces.length} {spaces.length === 1 ? "Space" : "Spaces"} in Library
        </h2>
        <Button
          ref={trigger}
          variant="ghost"
          size="sm"
          className="px-0 text-[12px] leading-4 text-muted-foreground xl:h-4"
          disabled={!hydrated}
          onClick={() => {
            setCreating(true);
          }}
        >
          <Plus aria-hidden="true" /> New Space
        </Button>
      </div>
      {creating && (
        <CreateCollectionForm
          collections={collections}
          returnFocus={trigger}
          onClose={() => {
            setCreating(false);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        />
      )}
      <SpaceGrid spaces={spaces} counts={counts} />
    </section>
  );
};
