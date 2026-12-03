import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useAsyncQueuer } from "@tanstack/react-pacer/async-queuer";
import { useDebouncer } from "@tanstack/react-pacer/debouncer";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { z } from "zod";

import { membershipQueryKeys } from "@/features/collections/public";
import type { AssetAttributes } from "@/features/items/content/schema";
import {
  assetReferences,
  mapContentAssets,
} from "@/features/items/content/serialization";
import { editDocument, updateItemInput } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import type { SharedEditorHandle } from "@/features/items/ui/components/editor/shared-editor.client";
import { rpcQuery } from "@/lib/orpc/query";

const defaults = (detail: ItemDetail) => ({
  title: detail.title,
  description: detail.description ?? "",
  itemType: detail.itemType,
  notes: detail.notes,
  tags: detail.tags.join(", "),
  usage: detail.usage ?? "",
  scope: detail.scope ?? "",
  compatibility: detail.compatibility ?? "",
  sources: detail.sources.map(({ url, project, commit, document }) => ({
    draftId: crypto.randomUUID(),
    url: url ?? undefined,
    project,
    commit,
    document,
  })),
});
type Draft = ReturnType<typeof defaults>;
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const patch = (value: Draft, old: Draft) => ({
  title: value.title === old.title ? undefined : value.title,
  description:
    value.description === old.description
      ? undefined
      : value.description || null,
  itemType: value.itemType === old.itemType ? undefined : value.itemType,
  notes: value.notes === old.notes ? undefined : value.notes,
  tags: value.tags === old.tags ? undefined : value.tags.split(","),
  usage: value.usage === old.usage ? undefined : value.usage || null,
  scope: value.scope === old.scope ? undefined : value.scope || null,
  compatibility:
    value.compatibility === old.compatibility
      ? undefined
      : value.compatibility || null,
  sources: same(value.sources, old.sources)
    ? undefined
    : value.sources.map(({ draftId: _draftId, ...source }) => source),
});

export const useEditItemForm = (detail: ItemDetail, onClose: () => void) => {
  // oxlint-disable-next-line react/hook-use-state -- Immutable edit-session snapshot.
  const [initial, _setInitial] = useState(() => defaults(detail));
  // oxlint-disable-next-line react/hook-use-state -- Preserve editor initialization across refetches.
  const [initialContent, _setInitialContent] = useState(() => ({
    document: detail.content,
    files: [],
  }));
  const acknowledged = useRef({
    metadata: initial,
    revision: detail.revision,
    generation: 0,
  });
  const generation = useRef(0);
  const editor = useRef<SharedEditorHandle>(null);
  const fileEdits = useRef(new Map<string, File>());
  // The live editor owns the document and its history. Acknowledged mappings
  // translate session-local IDs to canonical private storage IDs at save time.
  const uploaded = useRef(
    new Map<string, { file: File; attrs: AssetAttributes }>()
  );
  const client = useQueryClient();
  const queryKeys = [...membershipQueryKeys(), rpcQuery.items.archived.key()];
  const mutation = useMutation(
    rpcQuery.items.update.mutationOptions({
      onSuccess: async () => {
        await Promise.all(
          queryKeys.map(async (queryKey) => {
            await client.invalidateQueries({ queryKey });
          })
        );
      },
    })
  );
  const debounce = useDebouncer(
    (submit: () => void) => {
      submit();
    },
    { wait: 500 },
    (state) => ({ isPending: state.isPending })
  );
  const queue = useAsyncQueuer(
    async (submit: () => Promise<void>) => {
      await submit();
    },
    {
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
  const snapshot = (): z.input<typeof editDocument> | null => {
    if (generation.current === acknowledged.current.generation) {
      return null;
    }
    const parsed = editDocument.parse(editor.current?.snapshot());
    const files = new Map(
      parsed.files.map(({ assetId, file }) => [assetId, file])
    );
    for (const [assetId, file] of fileEdits.current) {
      files.set(assetId, file);
    }
    const toUpload = new Map<string, File>();
    const content = parsed.document.doc.content.map((node) =>
      mapContentAssets(node, (attachment) => {
        const id = attachment.attrs.assetId;
        const file = files.get(id);
        const saved = uploaded.current.get(id);
        if (file && saved?.file !== file) {
          toUpload.set(id, file);
          return attachment;
        }
        if (saved) {
          return {
            ...attachment,
            attrs: {
              ...attachment.attrs,
              assetId: saved.attrs.assetId,
              filename: saved.attrs.filename,
              size: saved.attrs.size,
              mediaType: saved.attrs.mediaType,
            },
          };
        }
        return attachment;
      })
    );
    return {
      document: {
        ...parsed.document,
        doc: { ...parsed.document.doc, content },
      },
      files: [...toUpload].map(([assetId, file]) => ({ assetId, file })),
    };
  };
  const inputFor = (value: Draft) =>
    updateItemInput.parse({
      id: detail.id,
      revision: acknowledged.current.revision,
      ...patch(value, acknowledged.current.metadata),
      content: snapshot() ?? undefined,
    });
  const form = useForm({
    defaultValues: initial,
    validators: {
      onSubmit: ({ value }) => {
        let message: string | undefined;
        try {
          inputFor(value);
        } catch {
          message =
            "Check the title, Source information and Content before saving.";
        }
        return message;
      },
    },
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
      const savedGeneration = generation.current;
      const input = inputFor(value);
      if (
        !same(value, acknowledged.current.metadata) ||
        input.content !== undefined
      ) {
        const saved = await mutation.mutateAsync(input);
        for (const { draftId, assetId } of saved.replacements) {
          const file = input.content?.files.find(
            (entry) => entry.assetId === draftId
          )?.file;
          const attrs =
            saved.content &&
            assetReferences(saved.content).find(
              (entry) => entry.assetId === assetId
            );
          if (file && attrs) {
            uploaded.current.set(draftId, { file, attrs });
          }
        }
        acknowledged.current = {
          metadata: value,
          revision: saved.revision,
          generation: savedGeneration,
        };
      }
      if (
        meta.close &&
        same(formApi.state.values, acknowledged.current.metadata) &&
        generation.current === acknowledged.current.generation
      ) {
        onClose();
      }
    },
  });
  const { start, stop } = queue;
  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);
  const contentChanged = () => {
    generation.current += 1;
    if (queue.state.isRunning) {
      debounce.maybeExecute(() => {
        queue.addItem(async () => {
          await form.handleSubmit({ close: false });
        });
      });
    }
  };
  const fileChanged = (assetId: string, file: File) => {
    fileEdits.current.set(assetId, file);
    contentChanged();
  };
  const busy = debounce.state.isPending || queue.state.hasWork;
  const unsaved = () =>
    !same(form.state.values, acknowledged.current.metadata) ||
    generation.current !== acknowledged.current.generation;
  const blocker = useBlocker({
    withResolver: true,
    shouldBlockFn: () => unsaved() || queue.state.hasWork,
    enableBeforeUnload: () => unsaved() || queue.state.hasWork,
  });
  const conflict =
    mutation.error instanceof ORPCError && mutation.error.code === "CONFLICT";
  const save = (close: boolean) => {
    debounce.cancel();
    queue.clear();
    queue.addItem(async () => {
      await form.handleSubmit({ close });
    });
    queue.start();
  };
  const discard = async () => {
    await client.invalidateQueries({
      queryKey: rpcQuery.items.detail.key({ input: { id: detail.id } }),
    });
    onClose();
  };
  return {
    form,
    editor,
    initialContent,
    busy,
    conflict,
    failed: mutation.isError,
    save,
    discard,
    blocker,
    contentChanged,
    fileChanged,
  };
};
