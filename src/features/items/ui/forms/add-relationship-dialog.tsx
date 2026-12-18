import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useId, useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { relationshipInput, relationshipTypes } from "@/features/items/schemas";
import type {
  RelationshipInput,
  RelationshipTarget,
} from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const targetOptions = (targets: RelationshipTarget[]) => {
  const entries = targets.map((entry) => ({
    ...entry,
    label: [
      entry.title,
      ...(entry.itemType === null ? [] : [entry.itemType]),
      entry.memberships.length === 0
        ? "Inbox"
        : entry.memberships.map(({ path }) => path).join("; "),
    ].join(" — "),
  }));
  const counts = new Map<string, number>();
  for (const { label } of entries) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return entries.map((entry) => ({
    ...entry,
    label:
      counts.get(entry.label) === 1
        ? entry.label
        : `${entry.label} — Item ID: ${entry.id}`,
  }));
};

type TargetOption = ReturnType<typeof targetOptions>[number];

export const AddRelationshipDialog = ({
  itemId,
  refreshing,
  trigger,
}: {
  // The trigger's look where it sits (Item page "Link Item").
  trigger?: {
    label: string;
    variant?: "outline" | "ghost";
    className?: string;
    icon?: ReactNode;
  };
  itemId: string;
  refreshing: boolean;
}) => {
  const id = useId();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const targets = useQuery({
    ...rpcQuery.items.relationshipTargets.queryOptions({
      input: { sourceItemId: itemId },
    }),
    enabled: open,
  });
  const mutation = useMutation(
    rpcQuery.items.addRelationship.mutationOptions({
      onSuccess: async (_, { sourceItemId, targetItemId }) => {
        await Promise.all(
          [sourceItemId, targetItemId].map(async (endpointId) => {
            await client.invalidateQueries({
              queryKey: rpcQuery.items.detail.key({
                input: { id: endpointId },
              }),
            });
          })
        );
        setOpen(false);
      },
    })
  );
  const defaults: RelationshipInput = {
    sourceItemId: itemId,
    targetItemId: "",
    type: "related to",
  };
  const form = useForm({
    defaultValues: defaults,
    validators: { onSubmit: relationshipInput },
    onSubmit: async ({ value, formApi }) => {
      await mutation.mutateAsync(value);
      formApi.reset();
    },
  });
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const targetId = useSelector(
    form.store,
    (state) => state.values.targetItemId
  );
  const entries = targetOptions(targets.data ?? []);
  const disabled = isSubmitting || targets.isFetching || targets.isError;
  const canSubmit = !disabled && entries.some((entry) => entry.id === targetId);

  return (
    <Dialog
      open={open}
      onOpenChange={(next, details) => {
        if (isSubmitting) {
          details.cancel();
          return;
        }
        if (next) {
          form.reset();
          mutation.reset();
        }
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant={trigger?.variant ?? "outline"}
            className={trigger?.className ?? "w-full"}
            disabled={!hydrated || refreshing}
          />
        }
      >
        {trigger?.icon ?? <Plus aria-hidden="true" />}
        {trigger?.label ?? "Add Relationship"}
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Add Relationship</DialogTitle>
          <DialogDescription>
            Link this Item to another Item without changing the Content of
            either Item.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSubmit) {
              void form.handleSubmit().catch(() => {
                // Keep the draft and show the mutation error.
              });
            }
          }}
        >
          {targets.isFetching && <output>Loading Items…</output>}
          {targets.isError && (
            <RetryAlert
              message="Unable to load Items."
              pending={targets.isFetching}
              onRetry={() => {
                void targets.refetch();
              }}
            />
          )}
          <form.Field name="targetItemId">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={`${id}-target`}>Target Item</Label>
                <Combobox<TargetOption>
                  items={entries}
                  value={
                    entries.find((entry) => entry.id === field.state.value) ??
                    null
                  }
                  itemToStringLabel={(entry) => entry.label}
                  itemToStringValue={(entry) => entry.id}
                  isItemEqualToValue={(entry, selected) =>
                    entry.id === selected.id
                  }
                  onValueChange={(entry) => {
                    field.handleChange(entry?.id ?? "");
                    mutation.reset();
                  }}
                  disabled={disabled}
                >
                  <ComboboxInput
                    id={`${id}-target`}
                    placeholder="Search Items…"
                    disabled={disabled}
                    showClear
                  />
                  <ComboboxContent>
                    <ComboboxEmpty>No matching Items.</ComboboxEmpty>
                    <ComboboxList>
                      {(entry: TargetOption) => (
                        <ComboboxItem
                          key={entry.id}
                          value={entry}
                          className="wrap-anywhere"
                        >
                          {entry.label}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
              </div>
            )}
          </form.Field>
          <form.Field name="type">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={`${id}-type`}>Relationship type</Label>
                <NativeSelect
                  id={`${id}-type`}
                  className="w-full"
                  value={field.state.value}
                  disabled={isSubmitting}
                  onChange={(event) => {
                    const type = relationshipTypes.find(
                      (entry) => entry === event.target.value
                    );
                    if (type !== undefined) {
                      field.handleChange(type);
                      mutation.reset();
                    }
                  }}
                >
                  {relationshipTypes.map((type) => (
                    <NativeSelectOption key={type} value={type}>
                      {type}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            )}
          </form.Field>
          {mutation.isError && (
            <p role="alert" className="text-sm text-foreground">
              {mutation.error instanceof ORPCError &&
              mutation.error.code === "NOT_FOUND"
                ? mutation.error.message
                : "Unable to add Relationship. Try again."}
            </p>
          )}
          <DialogFooter>
            <DialogClose
              render={
                <Button variant="outline" size="lg" disabled={isSubmitting} />
              }
            >
              Cancel
            </DialogClose>
            <Button type="submit" size="lg" disabled={!canSubmit}>
              {isSubmitting ? "Adding…" : "Add Relationship"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
