import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { Pin } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

export const useItemPin = (id: string) => {
  const client = useQueryClient();
  const query = rpcQuery.items.listPinned.queryOptions();
  const { data, isError, refetch } = useQuery(query);
  const mutation = useMutation(
    rpcQuery.items.setPinned.mutationOptions({
      onSuccess: async () => {
        await client.invalidateQueries(query);
      },
      onError: () => {
        toast.add({ title: "Unable to update pin", type: "error" });
      },
    })
  );
  const pinned = data?.some((entry) => entry.id === id) ?? false;
  return {
    pinned,
    isError,
    ready: data !== undefined || isError,
    pending: mutation.isPending,
    toggle: () => {
      if (isError) {
        void refetch();
      } else {
        mutation.mutate({ id, pinned: !pinned });
      }
    },
  };
};

// Pins the Item to the top bar as a destination; the current view stays open.
export const ItemPin = ({ id }: { id: string }) => {
  const hydrated = useHydrated();
  const { pinned, isError, ready, pending, toggle } = useItemPin(id);
  let label = pinned ? "Pinned" : "Pin";
  if (isError) {
    label = "Reload pins";
  }
  return (
    <Button
      size="sm"
      variant="outline"
      aria-pressed={pinned}
      disabled={!hydrated || !ready || pending}
      onClick={toggle}
    >
      {!isError && (
        <Pin aria-hidden="true" className={cn(pinned && "fill-current")} />
      )}
      {/* The Item dialog keeps one header row on a phone. */}
      <span className={cn(!isError && "max-sm:sr-only")}>{label}</span>
    </Button>
  );
};
