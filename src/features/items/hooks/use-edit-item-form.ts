import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useAsyncQueuer } from "@tanstack/react-pacer/async-queuer";
import { useDebouncer } from "@tanstack/react-pacer/debouncer";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { ZodError } from "zod";
import type { z } from "zod";

import { toast } from "@/components/ui/toast";
import { contentNode } from "@/features/items/content/schema";
import type {
  AssetAttributes,
  ContentDocument,
} from "@/features/items/content/schema";
import {
  assetReferences,
  mapContentAssets,
} from "@/features/items/content/serialization";
import type { AssetNode } from "@/features/items/content/serialization";
import {
  sameContent,
  sameTechnicalContent,
} from "@/features/items/content/validation";
import {
  editDocument,
  sourceInput,
  updateItemInput,
} from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import type { RemovedBlock } from "@/features/items/ui/components/editor/removal-notice.client";
import type { SharedEditorHandle } from "@/features/items/ui/components/editor/shared-editor.client";
import { useSaveBeforeLeaving } from "@/hooks/use-save-before-leaving";
import { isNotFound } from "@/lib/orpc/errors";
import { rpcQuery } from "@/lib/orpc/query";
import {
  libraryWrites,
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";

const defaults = (detail: ItemDetail) => ({
  preserveVerification: false,
  title: detail.title,
  description: detail.description ?? "",
  itemType: detail.itemType,
  stance: detail.stance,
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
type SourceDraft = Draft["sources"][number];

// The fields a revision conflict compares, with their labels on the page.
export const conflictFieldLabels = {
  title: "Title",
  description: "Description",
  itemType: "Item type",
  stance: "Stance",
  notes: "Your note",
  tags: "Tags",
  usage: "Usage",
  scope: "Scope",
  compatibility: "Compatibility",
  sources: "Source",
  content: "Content",
} as const;
export type ConflictField = keyof typeof conflictFieldLabels;
type MetadataField = Exclude<ConflictField, "content">;
const metadataFields = Object.keys(conflictFieldLabels).filter(
  (field): field is MetadataField => field !== "content"
);

const sourceValue = ({ draftId: _draftId, ...source }: SourceDraft) => source;
// Source draft IDs are local list keys, not values.
const comparable = (draft: Draft, field: MetadataField): unknown =>
  field === "sources" ? draft.sources.map(sourceValue) : draft[field];
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const sameField = (a: Draft, b: Draft, field: MetadataField) =>
  same(comparable(a, field), comparable(b, field));

// A Source is saved only when every Source is valid; an invalid one stays a
// draft without holding back the other fields.
export const sourcesValid = (sources: SourceDraft[]) =>
  sources.every((source) => sourceInput.safeParse(sourceValue(source)).success);
export const sourceIssue = (source: SourceDraft) => {
  const result = sourceInput.safeParse(sourceValue(source));
  const issue = result.error?.issues[0];
  if (issue === undefined) {
    return null;
  }
  const [field] = issue.path;
  return {
    field:
      field === "project" || field === "commit" || field === "document"
        ? field
        : "url",
    message:
      field === "url"
        ? "Not a valid URL, so Source isn’t saved yet. Your other changes are."
        : issue.message,
  } as const;
};

const changed = <T>(next: T, previous: T) =>
  next === previous ? undefined : next;
const changedOptional = (next: string, previous: string) =>
  next === previous ? undefined : next || null;
const patch = (
  value: Draft,
  old: Draft,
  held: ReadonlySet<ConflictField> = new Set()
) => {
  const fields = {
    title: changed(value.title, old.title),
    description: changedOptional(value.description, old.description),
    itemType: changed(value.itemType, old.itemType),
    stance: changed(value.stance, old.stance),
    notes: changed(value.notes, old.notes),
    tags: changed(value.tags, old.tags)?.split(","),
    usage: changedOptional(value.usage, old.usage),
    scope: changedOptional(value.scope, old.scope),
    compatibility: changedOptional(value.compatibility, old.compatibility),
    sources: sameField(value, old, "sources")
      ? undefined
      : value.sources.map(sourceValue),
  };
  for (const field of held) {
    if (field !== "content") {
      fields[field] = undefined;
    }
  }
  return fields;
};

const metadataChanged = (
  value: Draft,
  old: Draft,
  held?: ReadonlySet<ConflictField>
) =>
  Object.values(patch(value, old, held)).some((field) => field !== undefined);

// Code, files, link targets, Sources and Compatibility are what an Item was
// verified against; the same values mean only its writing differs.
const sameVerifiedBasis = (
  verified: ItemDetail,
  draft: Draft,
  content: ContentDocument
) => {
  const basis = defaults(verified);
  return (
    sameField(basis, draft, "sources") &&
    sameField(basis, draft, "compatibility") &&
    sameTechnicalContent(verified.content, content)
  );
};

const isConflict = (error: unknown) =>
  error instanceof ORPCError && error.code === "CONFLICT";

export interface RevisionConflict {
  fields: ConflictField[];
  latest: ItemDetail;
  latestDraft: Draft;
}

// A block added in this session, under the identity its upload was given.
const storedAs = (attachment: AssetNode, stored: AssetAttributes) => ({
  ...attachment,
  attrs: {
    ...attachment.attrs,
    assetId: stored.assetId,
    filename: stored.filename,
    size: stored.size,
    mediaType: stored.mediaType,
  },
});

// The open editor of each Item, for an Undo offered by one that has closed.
const openEditors = new Map<string, RefObject<SharedEditorHandle | null>>();

const autosaveMeta: { close: boolean; onInvalid?: (field: string) => void } = {
  close: false,
};

export const useEditItemForm = (detail: ItemDetail, onClose: () => void) => {
  // Refetches must not reset the form or editor. Only resolving a revision
  // conflict with the latest Content replaces the editor session.
  const [session, setSession] = useState(() => ({
    initial: defaults(detail),
    initialContent: { document: detail.content, files: [] },
    editorKey: 0,
  }));
  const { initial, initialContent, editorKey } = session;
  // The Item as last seen Verified. Autosave can retire its evidence before the
  // owner says that an edit only corrected the writing.
  const [verified, setVerified] = useState<ItemDetail | null>(null);
  if (detail.validity === "verified" && detail !== verified) {
    setVerified(detail);
  }
  const acknowledged = useRef({
    metadata: initial,
    revision: detail.revision,
    validity: detail.validity,
    generation: 0,
    content: detail.content,
  });
  const generation = useRef(0);
  const editor = useRef<SharedEditorHandle>(null);
  useEffect(() => {
    openEditors.set(detail.id, editor);
    return () => {
      if (openEditors.get(detail.id) === editor) {
        openEditors.delete(detail.id);
      }
    };
  }, [detail.id]);
  const fileEdits = useRef(new Map<string, File>());
  // The live editor owns the document and its history. Acknowledged mappings
  // translate session-local IDs to canonical private storage IDs at save time.
  const uploaded = useRef(
    new Map<string, { file: File; attrs: AssetAttributes }>()
  );
  // Fields changed both here and in a newer revision wait for a decision.
  const [conflict, setConflict] = useState<RevisionConflict | null>(null);
  const held = useRef<ReadonlySet<ConflictField>>(new Set());
  const client = useQueryClient();
  const router = useRouter();
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  const mutation = useMutation(
    rpcQuery.items.update.mutationOptions({
      onSuccess: async () => {
        await invalidate(libraryWrites.itemAutosave());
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
  const autosave = (submit: () => Promise<void>) => {
    if (queue.state.isRunning) {
      debounce.maybeExecute(() => {
        queue.addItem(submit);
      });
    }
  };
  const snapshot = (): z.input<typeof editDocument> | null => {
    if (
      generation.current === acknowledged.current.generation ||
      held.current.has("content")
    ) {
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
        return saved ? storedAs(attachment, saved.attrs) : attachment;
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
  // Undo for a removal that was saved before its editor closed. The stored
  // file is kept for this, so only a block that never saved is uploaded.
  const restoreSaved = async (removed: RemovedBlock[]): Promise<void> => {
    const blocks = removed.map(({ json, index, assetId, file }) => {
      const saved = uploaded.current.get(assetId)?.attrs;
      return {
        json: mapContentAssets(contentNode.parse(json), (attachment) =>
          saved ? storedAs(attachment, saved) : attachment
        ),
        index,
        assetId: saved?.assetId ?? assetId,
        file: saved ? undefined : file,
      };
    });
    // Edit is open again: the block goes back there, beside newer changes.
    const open = openEditors.get(detail.id)?.current;
    if (open) {
      open.restore(blocks);
      return;
    }
    try {
      const latest = await client.query({
        ...rpcQuery.items.detail.queryOptions({ input: { id: detail.id } }),
        staleTime: 0,
      });
      // Discarding the edits leaves a removal unsaved, with nothing to undo.
      const present = new Set(
        assetReferences(latest.content).map(({ assetId }) => assetId)
      );
      const missing = blocks.filter(({ assetId }) => !present.has(assetId));
      if (missing.length === 0) {
        return;
      }
      const content = [...latest.content.doc.content];
      for (const { json, index } of missing) {
        content.splice(index, 0, json);
      }
      await mutation.mutateAsync(
        updateItemInput.parse({
          id: detail.id,
          revision: latest.revision,
          content: {
            document: { version: 1, doc: { type: "doc", content } },
            files: missing.flatMap(({ assetId, file }) =>
              file ? [{ assetId, file }] : []
            ),
          },
        })
      );
      await invalidate();
      toast.add({
        title: "Put back",
        description: `In ${latest.title}`,
        type: "success",
      });
    } catch (error) {
      void refreshOutdated(error);
      if (isNotFound(error)) {
        toast.add({
          title: "Unable to put it back",
          description: "This Item was moved to Trash or deleted.",
          type: "error",
        });
        return;
      }
      const toastId = toast.add({
        title: "Unable to put it back",
        description:
          error instanceof ORPCError && error.code === "CONFLICT"
            ? "This Item changed at the same time. Try again."
            : "Check your connection and try again.",
        type: "error",
        actionProps: {
          children: "Try again",
          onClick: () => {
            toast.close(toastId);
            void restoreSaved(removed);
          },
        },
      });
    }
  };
  const heldFor = (value: Draft) =>
    sourcesValid(value.sources)
      ? held.current
      : new Set<ConflictField>([...held.current, "sources"]);
  const stopPreserving = () => {
    form.setFieldValue("preserveVerification", false, {
      dontRunListeners: true,
    });
  };
  // The retired evidence that "Preserve verification" brings back, if any.
  const evidenceToReinstate = (value: Draft) =>
    value.preserveVerification &&
    acknowledged.current.validity === "needs-reverification" &&
    verified !== null &&
    sameVerifiedBasis(
      verified,
      acknowledged.current.metadata,
      acknowledged.current.content
    )
      ? verified.verification?.revision
      : undefined;
  const inputFor = (value: Draft) =>
    updateItemInput.parse({
      id: detail.id,
      revision: acknowledged.current.revision,
      ...patch(value, acknowledged.current.metadata, heldFor(value)),
      preserveVerification: value.preserveVerification,
      reinstateVerificationRevision: evidenceToReinstate(value),
      content: snapshot() ?? undefined,
    });
  const replaceContent = (document: ContentDocument) => {
    fileEdits.current.clear();
    uploaded.current.clear();
    setSession((previous) => ({
      ...previous,
      initialContent: { document, files: [] },
      editorKey: previous.editorKey + 1,
    }));
  };
  // Three-way merge onto the newest revision: fields changed only there are
  // taken, fields changed only here stay, and fields changed differently in
  // both are held for a decision.
  const rebase = async () => {
    const latest = await client.query({
      ...rpcQuery.items.detail.queryOptions({ input: { id: detail.id } }),
      staleTime: 0,
    });
    const base = acknowledged.current.metadata;
    const latestDraft = defaults(latest);
    const fields = new Set(held.current);
    const nextBase = { ...base };
    for (const field of metadataFields) {
      if (!sameField(latestDraft, base, field)) {
        Object.assign(nextBase, { [field]: latestDraft[field] });
        const mine = form.state.values;
        if (sameField(mine, base, field)) {
          form.setFieldValue(field, latestDraft[field], {
            dontRunListeners: true,
          });
        } else if (!sameField(mine, latestDraft, field)) {
          fields.add(field);
        }
      }
    }
    let { generation: savedGeneration } = acknowledged.current;
    if (!sameContent(latest.content, acknowledged.current.content)) {
      if (generation.current === savedGeneration) {
        replaceContent(latest.content);
        generation.current += 1;
        savedGeneration = generation.current;
      } else {
        fields.add("content");
      }
    }
    if (
      latest.validity !== "verified" &&
      acknowledged.current.validity === "verified"
    ) {
      // Validity was changed outside this form; that decision stands.
      stopPreserving();
    }
    acknowledged.current = {
      metadata: nextBase,
      revision: latest.revision,
      validity: latest.validity,
      generation: savedGeneration,
      content: latest.content,
    };
    held.current = fields;
    mutation.reset();
    setConflict(
      fields.size === 0 ? null : { fields: [...fields], latest, latestDraft }
    );
  };
  const submit = async (retry: boolean): Promise<void> => {
    const value = form.state.values;
    const savedGeneration = generation.current;
    const holding = heldFor(value);
    const input = inputFor(value);
    if (
      !metadataChanged(value, acknowledged.current.metadata, holding) &&
      input.content === undefined &&
      input.reinstateVerificationRevision === undefined
    ) {
      return;
    }
    let saved;
    try {
      saved = await mutation.mutateAsync(input);
    } catch (error) {
      if (retry && isConflict(error)) {
        await rebase();
        await submit(false);
        return;
      }
      throw error;
    }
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
    if (
      input.reinstateVerificationRevision !== undefined &&
      saved.validity !== "verified"
    ) {
      // Newer evidence replaced it elsewhere, so there is nothing to preserve.
      stopPreserving();
    }
    // Held fields keep their acknowledged value: they were not sent.
    const metadata = { ...value };
    for (const field of holding) {
      if (field !== "content") {
        Object.assign(metadata, {
          [field]: acknowledged.current.metadata[field],
        });
      }
    }
    if (saved.linkedSources.length > 0) {
      // Without them, the next Source edit would replace the list and drop them.
      const linked = saved.linkedSources.map((url) => ({
        draftId: crypto.randomUUID(),
        url,
        project: undefined,
        commit: undefined,
        document: undefined,
      }));
      metadata.sources = [...metadata.sources, ...linked];
      form.setFieldValue(
        "sources",
        (current) => [
          ...current,
          ...linked.filter(({ url }) =>
            current.every((source) => source.url !== url)
          ),
        ],
        { dontRunListeners: true }
      );
    }
    acknowledged.current = {
      metadata,
      revision: saved.revision,
      validity: saved.validity,
      generation:
        input.content === undefined
          ? acknowledged.current.generation
          : savedGeneration,
      content: saved.content ?? acknowledged.current.content,
    };
  };
  const form = useForm({
    defaultValues: initial,
    validators: {
      onSubmit: ({ value }) => {
        try {
          inputFor(value);
        } catch (error) {
          const issue = error instanceof ZodError ? error.issues[0] : undefined;
          return {
            field: issue?.path[0],
            message: issue?.message ?? "Unable to validate the Item.",
          };
        }
        return null;
      },
    },
    onSubmitMeta: autosaveMeta,
    listeners: {
      onChange: ({ formApi }) => {
        autosave(async () => {
          await formApi.handleSubmit({ close: false });
        });
      },
    },
    onSubmitInvalid: ({ formApi, meta }) => {
      if (meta.close) {
        const field = formApi.state.errors[0]?.field;
        meta.onInvalid?.(
          typeof field === "string" && Object.hasOwn(conflictFieldLabels, field)
            ? field
            : "content"
        );
      }
    },
    onSubmit: async ({ meta }) => {
      await submit(true);
      if (unsaved()) {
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
  const contentChanged = () => {
    generation.current += 1;
    autosave(async () => {
      await form.handleSubmit({ close: false });
    });
  };
  const fileChanged = (assetId: string, file: File) => {
    fileEdits.current.set(assetId, file);
    contentChanged();
  };
  const busy = debounce.state.isPending || queue.state.hasWork;
  const unsaved = () =>
    metadataChanged(form.state.values, acknowledged.current.metadata) ||
    generation.current !== acknowledged.current.generation ||
    evidenceToReinstate(form.state.values) !== undefined;
  const save = (close: boolean, onInvalid?: (field: string) => void) => {
    debounce.cancel();
    queue.clear();
    queue.addItem(async () => {
      await form.handleSubmit({ close, onInvalid });
    });
    queue.start();
  };
  const blocker = useSaveBeforeLeaving({
    unsaved,
    queue,
    save: () => {
      save(false);
    },
  });
  const resolve = (choice: "mine" | "latest") => {
    if (conflict === null) {
      return;
    }
    if (choice === "latest") {
      for (const field of conflict.fields) {
        if (field === "content") {
          replaceContent(conflict.latest.content);
          generation.current += 1;
          acknowledged.current.generation = generation.current;
        } else {
          form.setFieldValue(field, conflict.latestDraft[field], {
            dontRunListeners: true,
          });
        }
      }
    }
    held.current = new Set();
    setConflict(null);
    save(false);
  };
  const discard = async () => {
    const { queryKey } = rpcQuery.items.detail.queryOptions({
      input: { id: detail.id },
    });
    if (isNotFound(mutation.error)) {
      // The page's loader reads the Item again and knows where it went: its
      // place in Trash, or nowhere once it is deleted.
      await client.invalidateQueries({ queryKey, refetchType: "none" });
      await router.invalidate();
      if (isNotFound(client.getQueryState(queryKey)?.error)) {
        return;
      }
    } else {
      await client.invalidateQueries({ queryKey });
    }
    onClose();
  };
  return {
    form,
    editor,
    initialContent,
    editorKey,
    busy,
    conflict,
    staleConflict: conflict === null && isConflict(mutation.error),
    failed: mutation.isError,
    error: mutation.error,
    preservableVerification:
      verified !== null &&
      (detail.validity === "verified" ||
        (detail.validity === "needs-reverification" &&
          sameVerifiedBasis(verified, defaults(detail), detail.content)))
        ? verified.verification
        : null,
    save,
    restoreSaved: (blocks: RemovedBlock[]) => {
      void restoreSaved(blocks);
    },
    keepMine: () => {
      resolve("mine");
    },
    takeLatest: () => {
      resolve("latest");
    },
    discard,
    blocker,
    contentChanged,
    fileChanged,
  };
};
