import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { Folder, FolderPlus, Layers, X } from "lucide-react";
import { useId } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { collectionPath } from "@/features/collections/hierarchy";
import { membershipQueryKeys } from "@/features/collections/membership-queries";
import { membershipInput } from "@/features/collections/schemas";
import type { MembershipReference } from "@/features/collections/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const useInvalidateMembership = (itemId: string) => {
  const client = useQueryClient();
  return async () => {
    await Promise.all(
      membershipQueryKeys(itemId).map(async (queryKey) => {
        await client.invalidateQueries({ queryKey });
      })
    );
  };
};

// Missing Item or Collection errors carry a user-facing message.
const membershipError = (error: unknown, fallback: string) =>
  error instanceof ORPCError && error.code === "NOT_FOUND"
    ? error.message
    : fallback;

const AddMembershipForm = ({
  itemId,
  memberships,
  refreshing,
}: {
  itemId: string;
  memberships: MembershipReference[];
  refreshing: boolean;
}) => {
  const id = useId();
  const hydrated = useHydrated();
  const invalidateMembership = useInvalidateMembership(itemId);
  const {
    data: collections,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(rpcQuery.collections.list.queryOptions());
  const destinations = collections.filter(
    ({ id: collectionId }) =>
      !memberships.some((entry) => entry.collectionId === collectionId)
  );
  const mutation = useMutation(
    rpcQuery.collections.addMembership.mutationOptions({
      onSuccess: invalidateMembership,
    })
  );
  const form = useForm({
    defaultValues: { itemId, collectionId: "" },
    validators: { onSubmit: membershipInput },
    onSubmit: async ({ value, formApi }) => {
      await mutation.mutateAsync(value);
      formApi.reset();
    },
  });
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const selection = useSelector(
    form.store,
    (state) => state.values.collectionId
  );

  if (isRefetchError) {
    return (
      <RetryAlert
        message="Unable to load Collections."
        pending={isFetching}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }
  const disabled = !hydrated || isSubmitting || refreshing || isFetching;
  const canSubmit =
    !disabled && destinations.some((entry) => entry.id === selection);
  if (destinations.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No more Collections available.
      </p>
    );
  }
  return (
    <form
      aria-label="Add to Collection"
      className="space-y-2 border-t pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit) {
          void form.handleSubmit().catch(() => {
            // Keep the draft and show the mutation error.
          });
        }
      }}
    >
      <form.Field name="collectionId">
        {(field) => (
          <div className="space-y-1">
            <Label htmlFor={id} className="text-sm text-muted-foreground">
              Collection
            </Label>
            <NativeSelect
              className="w-full min-w-0"
              id={id}
              required
              disabled={disabled}
              value={field.state.value}
              onChange={(event) => {
                field.handleChange(event.target.value);
                mutation.reset();
              }}
            >
              <NativeSelectOption value="">
                Select a Collection
              </NativeSelectOption>
              {destinations.map((entry) => (
                <NativeSelectOption value={entry.id} key={entry.id}>
                  {collectionPath(collections, entry)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        )}
      </form.Field>
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {membershipError(
            mutation.error,
            "Unable to add Membership. Try again."
          )}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={!canSubmit}>
        <FolderPlus aria-hidden="true" />
        {isSubmitting ? "Adding…" : "Add to Collection"}
      </Button>
    </form>
  );
};

export const MembershipPanel = ({
  itemId,
  memberships,
  refreshing,
}: {
  itemId: string;
  memberships: MembershipReference[];
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const invalidateMembership = useInvalidateMembership(itemId);
  const mutation = useMutation(
    rpcQuery.collections.removeMembership.mutationOptions({
      onSuccess: invalidateMembership,
    })
  );
  return (
    <section aria-label="Membership" className="min-w-0">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="flex items-center gap-2 font-semibold">
              <Layers
                aria-hidden="true"
                className="size-4 shrink-0 text-primary"
              />
              Membership
            </h2>
          </CardTitle>
          <CardAction>
            <Badge
              variant="outline"
              className="tabular-nums"
              aria-live="polite"
            >
              {memberships.length}
            </Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-4">
          {memberships.length > 0 ? (
            <ul className="space-y-2">
              {memberships.map(({ collectionId, path }) => (
                <li
                  key={collectionId}
                  className="flex min-w-0 items-center gap-2 rounded-lg border bg-muted/20 p-2"
                >
                  <Link
                    to="/collections/$collectionId"
                    params={{ collectionId }}
                    className="flex min-w-0 flex-1 items-start gap-2 rounded-md p-1 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Folder
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    <span className="wrap-anywhere">{path}</span>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    title="Remove from Collection"
                    aria-label={`Remove from Collection: ${path}`}
                    disabled={!hydrated || mutation.isPending || refreshing}
                    onClick={() => {
                      mutation.mutate({ itemId, collectionId });
                    }}
                  >
                    <X aria-hidden="true" />
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-lg border border-dashed bg-muted/20 p-3">
              <p className="text-sm font-medium">No Collection Membership</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Add this Item to one or more Collections to organize it.
              </p>
            </div>
          )}
          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {membershipError(
                mutation.error,
                "Unable to remove Membership. Try again."
              )}
            </p>
          )}
          <AddMembershipForm
            itemId={itemId}
            memberships={memberships}
            refreshing={refreshing || mutation.isPending}
          />
        </CardContent>
      </Card>
    </section>
  );
};
