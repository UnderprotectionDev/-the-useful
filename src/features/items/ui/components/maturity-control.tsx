import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";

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

export const MaturityControl = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const refresh = useInvalidateItemLifecycle(detail.id);
  const mutation = useMutation(
    rpcQuery.items.update.mutationOptions({
      onSuccess: refresh,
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
  const raw = detail.maturity === "raw";
  const { label, action, next } = maturityActions[detail.maturity];
  return (
    <section aria-label="Maturity">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Maturity</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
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
              <Button
                variant="outline"
                disabled={!hydrated || refreshing || mutation.isPending}
                focusableWhenDisabled
                aria-busy={mutation.isPending}
                onClick={() => {
                  mutation.mutate({
                    id: detail.id,
                    revision: detail.revision,
                    maturity: next,
                  });
                }}
              >
                {mutation.isPending ? "Saving…" : action}
              </Button>
            )}
          </div>
          {mutation.isError && (
            <p role="alert" className="text-sm text-foreground">
              {lifecycleErrorMessage(
                mutation.error,
                "Unable to update Maturity. Try again."
              )}
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
};
