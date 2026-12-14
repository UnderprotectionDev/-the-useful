import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useAsyncQueuer } from "@tanstack/react-pacer/async-queuer";
import { useDebouncer } from "@tanstack/react-pacer/debouncer";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import {
  guidanceFields,
  updateGuidanceInput,
} from "@/features/collections/schemas";
import type { CollectionGuidance } from "@/features/collections/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const sameText = (a: CollectionGuidance, b: CollectionGuidance) =>
  guidanceFields.every(({ name }) => a[name] === b[name]);

export const useCollectionGuidanceForm = ({
  id,
  guidance,
  onClose,
}: {
  id: string;
  guidance: CollectionGuidance;
  onClose: () => void;
}) => {
  // Keep the edit session's own acknowledged revision, not a background refetch's.
  const acknowledged = useRef(guidance);
  const client = useQueryClient();
  const { queryKey } = rpcQuery.collections.getGuidance.queryOptions({
    input: { id },
  });
  const mutation = useMutation({
    ...rpcQuery.collections.updateGuidance.mutationOptions(),
    onSuccess: async (saved) => {
      client.setQueryData(queryKey, (current) => ({ ...current, ...saved }));
      await client.invalidateQueries({ queryKey: rpcQuery.search.key() });
    },
  });
  // The form is created after these hooks, so each queued item carries its own submit call.
  const debounce = useDebouncer(
    (enqueueAutosave: () => void) => {
      enqueueAutosave();
    },
    {
      wait: 500,
      key: import.meta.env.DEV ? "collection-guidance-debounce" : undefined,
    },
    (state) => ({ isPending: state.isPending })
  );
  const queue = useAsyncQueuer(
    async (submitForm: () => Promise<void>) => {
      await submitForm();
    },
    {
      key: import.meta.env.DEV ? "collection-guidance-autosave" : undefined,
      concurrency: 1,
      maxSize: 1,
      started: false,
      onError: (_error, _item, queuer) => {
        queuer.clear();
        queuer.stop();
        debounce.cancel();
      },
    },
    (state) => ({
      hasWork: state.size > 0 || state.activeItems.length > 0,
      isRunning: state.isRunning,
    })
  );
  const form = useForm({
    defaultValues: { id, ...guidance },
    validators: { onSubmit: updateGuidanceInput },
    onSubmitMeta: { close: false },
    listeners: {
      onChange: ({ formApi }) => {
        if (queue.state.isRunning) {
          debounce.maybeExecute(() => {
            queue.addItem(async () => {
              await formApi.handleSubmit({ close: false });
            });
          });
        }
      },
    },
    onSubmit: async ({ value, formApi, meta }) => {
      if (!sameText(value, acknowledged.current)) {
        acknowledged.current = await mutation.mutateAsync({
          ...value,
          revision: acknowledged.current.revision,
        });
      }
      if (meta.close && sameText(formApi.state.values, acknowledged.current)) {
        onClose();
      }
    },
  });
  const { start, stop } = queue;
  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);
  const busy = queue.state.hasWork || debounce.state.isPending;
  const hasUnsavedChanges = () =>
    !sameText(form.state.values, acknowledged.current);
  const blocker = useBlocker({
    withResolver: true,
    shouldBlockFn: () => hasUnsavedChanges() || queue.state.hasWork,
    enableBeforeUnload: () => hasUnsavedChanges() || queue.state.hasWork,
  });
  const conflict =
    mutation.error instanceof ORPCError && mutation.error.code === "CONFLICT";
  const save = () => {
    debounce.cancel();
    queue.clear();
    queue.addItem(async () => {
      await form.handleSubmit({ close: true });
    });
    queue.start();
  };
  const discard = async () => {
    await client.invalidateQueries({ queryKey });
    onClose();
  };
  return {
    form,
    busy,
    conflict,
    failed: mutation.isError,
    save,
    discard,
    blocker,
  };
};
