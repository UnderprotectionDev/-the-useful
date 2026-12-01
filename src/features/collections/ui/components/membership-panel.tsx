import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { collectionPath } from "@/features/collections/hierarchy";
import { membershipInput } from "@/features/collections/schemas";
import type { MembershipReference } from "@/features/collections/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const useInvalidateMembership = (itemId: string) => {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      client.invalidateQueries({
        queryKey: rpcQuery.items.detail.key({ input: { id: itemId } }),
      }),
      client.invalidateQueries({ queryKey: rpcQuery.items.inbox.key() }),
      client.invalidateQueries({
        queryKey: rpcQuery.collections.listItems.key(),
      }),
    ]);
  };
};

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
      <div className="space-y-2">
        <p role="alert">Unable to load Collections.</p>
        <Button
          variant="outline"
          disabled={isFetching}
          onClick={() => {
            void refetch();
          }}
        >
          Retry
        </Button>
      </div>
    );
  }
  const disabled = !hydrated || isSubmitting || refreshing || isFetching;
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
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled && destinations.some((entry) => entry.id === selection)) {
          void form.handleSubmit().catch(() => {
            // Keep the draft and show the mutation error.
          });
        }
      }}
    >
      <form.Field name="collectionId">
        {(field) => (
          <div className="space-y-1">
            <Label htmlFor={id}>Collection</Label>
            <NativeSelect
              className="w-full max-w-md"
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
          {mutation.error instanceof ORPCError &&
          mutation.error.code === "NOT_FOUND"
            ? mutation.error.message
            : "Unable to add Membership. Try again."}
        </p>
      )}
      <Button
        type="submit"
        variant="outline"
        disabled={
          disabled || !destinations.some((entry) => entry.id === selection)
        }
      >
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
    <div className="space-y-3">
      {memberships.length > 0 ? (
        <ul className="space-y-1">
          {memberships.map(({ collectionId, path }) => (
            <li
              key={collectionId}
              className="flex flex-wrap items-center gap-2"
            >
              <Link
                to="/collections/$collectionId"
                params={{ collectionId }}
                className="underline"
              >
                {path}
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Remove from Collection: ${path}`}
                disabled={!hydrated || mutation.isPending || refreshing}
                onClick={() => {
                  mutation.mutate({ itemId, collectionId });
                }}
              >
                Remove from Collection
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p>No Collection Membership</p>
      )}
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {mutation.error instanceof ORPCError &&
          mutation.error.code === "NOT_FOUND"
            ? mutation.error.message
            : "Unable to remove Membership. Try again."}
        </p>
      )}
      <AddMembershipForm
        itemId={itemId}
        memberships={memberships}
        refreshing={refreshing || mutation.isPending}
      />
    </div>
  );
};
