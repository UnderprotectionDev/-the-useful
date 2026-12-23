import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { Pin } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

export const useCollectionPin = (id: string) => {
  const client = useQueryClient();
  const query = rpcQuery.collections.listPinned.queryOptions();
  const { data, isError, refetch } = useQuery(query);
  const mutation = useMutation(
    rpcQuery.collections.setPinned.mutationOptions({
      onSuccess: async () => {
        await client.invalidateQueries(query);
      },
      onError: () => {
        toast.add({ title: "Unable to update pin", type: "error" });
      },
    })
  );
  const pinned = data?.includes(id) ?? false;
  return {
    pinned,
    isError,
    disabled: (!data && !isError) || mutation.isPending,
    toggle: () => {
      if (isError) {
        void refetch();
      } else {
        mutation.mutate({ id, pinned: !pinned });
      }
    },
  };
};

export const CollectionPin = ({ id }: { id: string }) => {
  const hydrated = useHydrated();
  const { pinned, isError, disabled, toggle } = useCollectionPin(id);
  let label = pinned ? "Pinned" : "Pin";
  if (isError) {
    label = "Reload pins";
  }
  return (
    <Button
      variant="outline"
      aria-pressed={pinned}
      disabled={!hydrated || disabled}
      onClick={toggle}
      className="h-8 gap-1.5 border-border px-2.5 font-sans font-normal aria-pressed:bg-selection"
    >
      <Pin
        aria-hidden="true"
        className={cn("size-3.5", pinned && !isError && "fill-current")}
      />
      {label}
    </Button>
  );
};
