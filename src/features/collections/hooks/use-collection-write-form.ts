import { ORPCError } from "@orpc/client";
import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import type { StandardSchemaV1 } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";

import type { CollectionSummary } from "@/features/collections/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const formError = (error: unknown) => {
  if (
    error instanceof ORPCError &&
    (error.code === "CONFLICT" ||
      error.code === "BAD_REQUEST" ||
      error.code === "NOT_FOUND")
  ) {
    return error.message;
  }
  return "Unable to save. Try again.";
};

export const useCollectionWriteForm = <TInput extends object, TError>({
  defaultValues,
  schema,
  mutationOptions,
  onSaved,
}: {
  defaultValues: TInput;
  schema: StandardSchemaV1<TInput, unknown>;
  mutationOptions: UseMutationOptions<CollectionSummary, TError, TInput>;
  onSaved: (saved: CollectionSummary) => void | Promise<void>;
}) => {
  const client = useQueryClient();
  const mutation = useMutation({
    ...mutationOptions,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: rpcQuery.collections.key() }),
        client.invalidateQueries({ queryKey: rpcQuery.library.home.key() }),
        client.invalidateQueries({ queryKey: rpcQuery.search.key() }),
        client.invalidateQueries({ queryKey: rpcQuery.items.listOpen.key() }),
        client.invalidateQueries({ queryKey: rpcQuery.items.listPinned.key() }),
        client.invalidateQueries({ queryKey: rpcQuery.items.allItems.key() }),
        client.invalidateQueries({
          queryKey: rpcQuery.items.review.list.key(),
        }),
        client.invalidateQueries({
          queryKey: rpcQuery.items.relationshipTargets.key(),
        }),
        client.invalidateQueries({
          queryKey: rpcQuery.items.trashedDetail.key(),
        }),
      ]);
    },
  });
  const form = useForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    listeners: {
      onChange: () => {
        if (mutation.isError) {
          mutation.reset();
        }
      },
    },
    onSubmit: async ({ value }) => {
      const saved = await mutation.mutateAsync(value);
      await onSaved(saved);
    },
  });
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const submit = async () => {
    if (!form.state.isSubmitting) {
      await form.handleSubmit();
    }
  };
  return {
    form,
    submit,
    isSubmitting,
    error: mutation.isError ? formError(mutation.error) : undefined,
  };
};
