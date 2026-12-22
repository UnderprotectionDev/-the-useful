import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useInvalidateItemLifecycle } from "@/features/items/hooks/use-invalidate-item-lifecycle";
import type { ItemDetail } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

import { lifecycleErrorMessage } from "./lifecycle-confirmation";

type Maturity = ItemDetail["maturity"];

const maturityActions: Record<
  Maturity,
  { label: string; action: string; next: Maturity }
> = {
  raw: { label: "Raw", action: "Mark as reviewed", next: "reviewed" },
  reviewed: { label: "Reviewed", action: "Mark as raw", next: "raw" },
};

export const MaturityAction = ({
  item,
  refreshing = false,
  variant = "outline",
  icon,
  className,
  onChanged,
}: {
  item: Pick<ItemDetail, "id" | "revision" | "maturity">;
  refreshing?: boolean;
  variant?: "default" | "outline";
  icon?: ReactNode;
  className?: string;
  // Runs before the lists refresh, e.g. to move on to the next Item.
  onChanged?: () => void;
}) => {
  const hydrated = useHydrated();
  const refresh = useInvalidateItemLifecycle(item.id);
  const mutation = useMutation(
    rpcQuery.items.update.mutationOptions({
      onSuccess: async () => {
        onChanged?.();
        await refresh();
      },
      onError: async (error) => {
        if (
          error instanceof ORPCError &&
          (error.code === "CONFLICT" || error.code === "NOT_FOUND")
        ) {
          await refresh();
        }
      },
    })
  );
  const { action, next } = maturityActions[item.maturity];
  return (
    <>
      <Button
        variant={variant}
        className={className}
        disabled={!hydrated || refreshing || mutation.isPending}
        focusableWhenDisabled
        aria-busy={mutation.isPending}
        onClick={() => {
          mutation.mutate({
            id: item.id,
            revision: item.revision,
            maturity: next,
          });
        }}
      >
        {!mutation.isPending && icon}
        {mutation.isPending ? "Saving…" : action}
      </Button>
      {mutation.isError && (
        <p role="alert" className="basis-full text-sm text-foreground">
          {lifecycleErrorMessage(
            mutation.error,
            "Unable to update Maturity. Try again."
          )}
        </p>
      )}
    </>
  );
};

export const MaturityControl = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => {
  const raw = detail.maturity === "raw";
  const { label } = maturityActions[detail.maturity];
  return (
    <section aria-label="Maturity">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Maturity</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span aria-live="polite">
              <Badge>
                {raw && (
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full bg-subtle-foreground"
                  />
                )}
                {label}
              </Badge>
            </span>
            {detail.lifecycle !== "trashed" && (
              <MaturityAction item={detail} refreshing={refreshing} />
            )}
          </div>
        </CardContent>
      </Card>
    </section>
  );
};
