import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useAsyncQueuer } from "@tanstack/react-pacer/async-queuer";
import { useDebouncer } from "@tanstack/react-pacer/debouncer";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import type { EditableCollectionGuidance } from "@/features/collections/guidance-schemas";
import { guidanceFields } from "@/features/collections/schemas";
import { contentDocumentShape } from "@/features/items/schemas";
import { useSaveBeforeLeaving } from "@/hooks/use-save-before-leaving";
import { isSignedOut } from "@/lib/orpc/errors";
import { rpcQuery } from "@/lib/orpc/query";
import {
  libraryWrites,
  useInvalidateLibrary,
} from "@/lib/orpc/use-invalidate-library";

const serializeGuidance = (data: EditableCollectionGuidance) => ({
  purpose: data.purpose,
  description: data.description,
  notes: data.notes,
  richNotes: data.notesDocument ? JSON.stringify(data.notesDocument) : "",
  noteItemIds: data.noteItemIds ?? [],
});

const sameGuidance = (
  values: ReturnType<typeof serializeGuidance>,
  saved: EditableCollectionGuidance
) => {
  const baseline = serializeGuidance(saved);
  return (
    guidanceFields.every(({ name }) => values[name] === baseline[name]) &&
    values.richNotes === baseline.richNotes &&
    values.noteItemIds.join(",") === baseline.noteItemIds.join(",")
  );
};
export const useCollectionGuidanceForm = ({
  id,
  guidance,
  onClose,
}: {
  id: string;
  guidance: EditableCollectionGuidance;
  onClose: () => void;
}) => {
  // Keep the edit session's own acknowledged revision, not a background refetch's.
  const acknowledged = useRef(guidance);
  const client = useQueryClient();
  const invalidate = useInvalidateLibrary();
  const { queryKey } = rpcQuery.collections.getGuidance.queryOptions({
    input: { id },
  });
  const mutation = useMutation({
    ...rpcQuery.collections.updateGuidance.mutationOptions(),
    onSuccess: async (saved) => {
      client.setQueryData(
        queryKey,
        (current) =>
          current && {
            ...current,
            ...saved,
            notesDocument: saved.notesDocument,
            noteItemIds: saved.noteItemIds,
          }
      );
      await invalidate(libraryWrites.guidanceAutosave());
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
    defaultValues: serializeGuidance(guidance),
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
      if (!sameGuidance(value, acknowledged.current)) {
        const { richNotes, ...fields } = value;
        acknowledged.current = await mutation.mutateAsync({
          ...fields,
          id,
          notesDocument:
            richNotes === ""
              ? undefined
              : contentDocumentShape.parse(JSON.parse(richNotes)),
          revision: acknowledged.current.revision,
        });
      }
      if (!sameGuidance(formApi.state.values, acknowledged.current)) {
        return;
      }
      // Nothing is left to lose, so the question about leaving is moot.
      blocker.stay();
      if (meta.close) {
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
    !sameGuidance(form.state.values, acknowledged.current);
  const save = (close = true) => {
    debounce.cancel();
    queue.clear();
    queue.addItem(async () => {
      await form.handleSubmit({ close });
    });
    queue.start();
  };
  const blocker = useSaveBeforeLeaving({
    unsaved: hasUnsavedChanges,
    queue,
    save: () => {
      save(false);
    },
  });
  const conflict =
    mutation.error instanceof ORPCError && mutation.error.code === "CONFLICT";
  const discard = async () => {
    await client.invalidateQueries({ queryKey });
    onClose();
  };
  return {
    form,
    waiting: debounce.state.isPending,
    busy,
    conflict,
    failed: mutation.isError,
    signedOut: isSignedOut(mutation.error),
    save,
    discard,
    blocker,
  };
};
