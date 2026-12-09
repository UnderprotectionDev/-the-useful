import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ItemDetail } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const isConflict = (error: unknown) =>
  error instanceof ORPCError && error.code === "CONFLICT";

export const MaturityControl = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const client = useQueryClient();
  const refresh = async () => {
    await client.invalidateQueries({
      queryKey: rpcQuery.items.detail.key({ input: { id: detail.id } }),
    });
  };
  const mutation = useMutation(
    rpcQuery.items.update.mutationOptions({
      onSuccess: refresh,
      onError: async (error) => {
        if (
          isConflict(error) ||
          (error instanceof ORPCError && error.code === "NOT_FOUND")
        ) {
          await refresh();
        }
      },
    })
  );
  const raw = detail.maturity === "raw";
  const action = raw ? "Mark as reviewed" : "Mark as raw";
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
                {raw ? "Raw" : "Reviewed"}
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
                    maturity: raw ? "reviewed" : "raw",
                  });
                }}
              >
                {mutation.isPending ? "Saving…" : action}
              </Button>
            )}
          </div>
          {mutation.isError && (
            <p role="alert" className="text-sm text-foreground">
              {isConflict(mutation.error)
                ? "Item changed in another session. Review the current state and try again."
                : "Unable to update Maturity. Try again."}
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
};
