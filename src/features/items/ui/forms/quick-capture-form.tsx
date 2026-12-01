import { isDefinedError } from "@orpc/client";
import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createClientOnlyFn } from "@tanstack/react-start";
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  captureInput,
  documentCapture,
  itemTypes,
  stances,
} from "@/features/items/schemas";
import type { CaptureInput, CapturedItem } from "@/features/items/schemas";
import { CaptureDestination } from "@/features/items/ui/components/capture-destination";
import { CaptureSourceFields } from "@/features/items/ui/components/capture-source-fields";
import { DuplicateSourceWarning } from "@/features/items/ui/components/duplicate-source-warning";
import type { SharedEditorHandle } from "@/features/items/ui/components/editor/shared-editor.client";
import { captureDraftInput } from "@/features/items/ui/forms/capture-draft";
import type {
  CaptureDraft,
  CaptureDefaults,
} from "@/features/items/ui/forms/capture-draft";
import { rpcQuery } from "@/lib/orpc/query";

type SavedItem = Pick<CapturedItem, "id" | "title">;
const SharedEditor = lazy(
  createClientOnlyFn(
    async () =>
      await import("@/features/items/ui/components/editor/shared-editor.client")
  )
);

const useCaptureForm = (
  defaults: CaptureDraft,
  capture: (input: CaptureInput) => Promise<SavedItem>,
  onSaved: (item: SavedItem) => void,
  snapshot: () => unknown,
  onInvalid: (message: string) => void
) =>
  useForm({
    defaultValues: defaults,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: captureDraftInput },
    onSubmitMeta: { allowDuplicate: false },
    onSubmit: async ({ value, meta }) => {
      let input: CaptureInput;
      try {
        input = captureInput.parse({
          ...value,
          content: documentCapture.parse(snapshot()),
          allowDuplicate: meta.allowDuplicate,
        });
      } catch (error) {
        onInvalid(
          error instanceof z.ZodError
            ? error.issues.map(({ message }) => message).join(" ")
            : "Content is not ready."
        );
        return;
      }
      onInvalid("");
      const saved = await capture(input);
      onSaved(saved);
    },
  });

interface CaptureSectionProps {
  form: ReturnType<typeof useCaptureForm>;
  id: string;
  isSubmitting: boolean;
}

const CaptureSourceAndNotes = ({
  form,
  id,
  isSubmitting,
}: CaptureSectionProps) => (
  <details className="space-y-3">
    <summary className="cursor-pointer font-medium">Source and Notes</summary>
    <form.Field name="sources" mode="array">
      {(field) => (
        <div className="space-y-2">
          {field.state.value.map((source, index) => (
            <form.Field key={source.draftId} name={`sources[${index}]`}>
              {(entry) => (
                <CaptureSourceFields
                  source={entry.state.value}
                  index={index}
                  disabled={isSubmitting}
                  onChange={entry.handleChange}
                  onRemove={() => {
                    field.removeValue(index);
                  }}
                />
              )}
            </form.Field>
          ))}
          <Button
            variant="outline"
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              field.pushValue({ draftId: crypto.randomUUID() });
            }}
          >
            Add Source
          </Button>
        </div>
      )}
    </form.Field>
    <form.Field name="notes">
      {(field) => (
        <div className="space-y-2">
          <Label htmlFor={`${id}-notes`}>Notes</Label>
          <Textarea
            id={`${id}-notes`}
            disabled={isSubmitting}
            value={field.state.value ?? ""}
            onChange={(event) => {
              field.handleChange(event.target.value);
            }}
          />
        </div>
      )}
    </form.Field>
  </details>
);

const CaptureProperties = ({ form, id, isSubmitting }: CaptureSectionProps) => (
  <details className="space-y-3">
    <summary className="cursor-pointer font-medium">
      Optional properties
    </summary>
    <form.Field name="itemType">
      {(field) => (
        <div className="space-y-2">
          <Label htmlFor={`${id}-type`}>Item type</Label>
          <NativeSelect
            id={`${id}-type`}
            value={field.state.value ?? ""}
            disabled={isSubmitting}
            onChange={(event) => {
              field.handleChange(
                itemTypes.find((type) => type === event.target.value)
              );
            }}
          >
            <NativeSelectOption value="">Unspecified</NativeSelectOption>
            {itemTypes.map((type) => (
              <NativeSelectOption key={type}>{type}</NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
    </form.Field>
    <form.Field name="stance">
      {(field) => (
        <div className="space-y-2">
          <Label htmlFor={`${id}-stance`}>Stance</Label>
          <NativeSelect
            id={`${id}-stance`}
            value={field.state.value ?? "unspecified"}
            disabled={isSubmitting}
            onChange={(event) => {
              field.handleChange(
                stances.find((stance) => stance === event.target.value)
              );
            }}
          >
            {stances.map((stance) => (
              <NativeSelectOption value={stance} key={stance}>
                {stance.charAt(0).toUpperCase() + stance.slice(1)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
    </form.Field>
    <form.Field name="tags">
      {(field) => (
        <div className="space-y-2">
          <Label htmlFor={`${id}-tags`}>Tags (comma-separated)</Label>
          <Input
            id={`${id}-tags`}
            value={field.state.value?.join(",") ?? ""}
            disabled={isSubmitting}
            onChange={(event) => {
              field.handleChange(event.target.value.split(","));
            }}
          />
        </div>
      )}
    </form.Field>
  </details>
);

export const QuickCaptureForm = ({
  defaults,
  onClose,
  onSaved,
}: {
  defaults: CaptureDefaults;
  onClose: () => void;
  onSaved: (item: SavedItem) => void;
}) => {
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const saveRef = useRef<HTMLButtonElement>(null);
  const editorRef = useRef<SharedEditorHandle>(null);
  const [contentError, setContentError] = useState("");
  const [editorReady, setEditorReady] = useState(false);
  useEffect(() => {
    if (editorReady && defaults.metadata.title) {
      saveRef.current?.focus();
    }
  }, [editorReady, defaults.metadata.title]);
  const id = useId();
  const mutation = useMutation(rpcQuery.items.capture.mutationOptions());
  const duplicate =
    isDefinedError(mutation.error) && mutation.error.code === "CONFLICT"
      ? mutation.error.data
      : null;
  const form = useCaptureForm(
    defaults.metadata,
    mutation.mutateAsync,
    onSaved,
    () => editorRef.current?.snapshot(),
    setContentError
  );
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const submissionErrors = useSelector(form.store, (state) => state.errors);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) {
          onClose();
        }
      }}
    >
      <DialogContent
        className="flex max-h-[min(90dvh,calc(100dvh-4rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl lg:max-w-4xl"
        initialFocus={defaults.metadata.title ? saveRef : undefined}
        showCloseButton={!isSubmitting}
      >
        <DialogHeader className="shrink-0 gap-1 border-b px-5 py-4 pr-12">
          <DialogTitle className="text-lg font-semibold">New Item</DialogTitle>
          <DialogDescription>
            Save anything useful to your Library.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onPaste={(event) => {
            if (
              !event.defaultPrevented &&
              event.clipboardData.files.length > 0
            ) {
              event.preventDefault();
              editorRef.current?.pasteFiles([...event.clipboardData.files]);
            }
          }}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!isSubmitting) {
              void form.handleSubmit().catch(() => {
                /* Query retains the failure. */
              });
            }
          }}
        >
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
              <div className="min-w-0 space-y-4">
                <form.Field name="title">
                  {(field) => (
                    <div className="space-y-2">
                      <Label htmlFor={`${id}-title`}>Title</Label>
                      <Input
                        id={`${id}-title`}
                        disabled={isSubmitting || !editorReady}
                        value={field.state.value}
                        onChange={(event) => {
                          field.handleChange(event.target.value);
                        }}
                        maxLength={300}
                        placeholder="Give this Item a title…"
                        className="h-10 text-base font-medium"
                      />
                    </div>
                  )}
                </form.Field>
                <Suspense fallback={<p>Loading editor…</p>}>
                  <SharedEditor
                    ref={editorRef}
                    initial={defaults.content}
                    disabled={isSubmitting || duplicate !== null}
                    autoFocus={!defaults.metadata.title}
                    onReady={() => {
                      setEditorReady(true);
                    }}
                    onDerivedTitle={(title) => {
                      if (form.getFieldMeta("title")?.isDirty !== true) {
                        form.setFieldValue("title", title, {
                          dontUpdateMeta: true,
                        });
                      }
                    }}
                  />
                </Suspense>
              </div>
              <aside className="min-w-0 space-y-4 border-t pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
                <form.Field name="collectionIds">
                  {(field) => (
                    <CaptureDestination
                      collections={collections}
                      selected={field.state.value}
                      disabled={isSubmitting}
                      onChange={field.handleChange}
                    />
                  )}
                </form.Field>

                <div className="border-t pt-3">
                  <CaptureSourceAndNotes
                    form={form}
                    id={id}
                    isSubmitting={isSubmitting}
                  />
                </div>
                <div className="border-t pt-3">
                  <CaptureProperties
                    form={form}
                    id={id}
                    isSubmitting={isSubmitting}
                  />
                </div>
              </aside>
            </div>
          </div>
          {contentError && (
            <p role="alert" className="mx-4 my-2 text-destructive">
              {contentError}
            </p>
          )}
          {submissionErrors.length > 0 && (
            <div
              role="alert"
              className="mx-4 my-2 max-h-28 shrink-0 overflow-y-auto rounded-lg border border-destructive bg-destructive/5 p-3 text-destructive"
            >
              <p>Correct the following before saving:</p>
              <ul className="list-disc pl-5">
                {[
                  ...new Set(
                    submissionErrors.flatMap((errors) =>
                      Object.values(errors).flatMap((issues) =>
                        issues.map(({ message }) => message)
                      )
                    )
                  ),
                ].map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </div>
          )}
          {mutation.isError && !duplicate && (
            <p
              role="alert"
              className="mx-4 my-2 max-h-28 shrink-0 overflow-y-auto rounded-lg border border-destructive bg-destructive/5 p-3 text-destructive"
            >
              Unable to save Item. Try again.
            </p>
          )}
          <div className="flex shrink-0 items-center justify-end gap-2 border-t bg-popover px-5 py-3">
            <span className="mr-auto hidden text-xs text-muted-foreground sm:block">
              Paste or drop files to add content
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              ref={saveRef}
              type="submit"
              disabled={isSubmitting || !editorReady}
            >
              {isSubmitting ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
        {duplicate && (
          <DuplicateSourceWarning
            matches={duplicate.matches}
            onOpenExisting={onClose}
            onCancel={() => {
              mutation.reset();
            }}
            onCreateSeparate={() => {
              void form.handleSubmit({ allowDuplicate: true }).catch(() => {
                /* Query retains the failure. */
              });
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
