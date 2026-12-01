import { isDefinedError } from "@orpc/client";
import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import {
  CodeXmlIcon,
  FilePlusIcon,
  LinkIcon,
  TextIcon,
  UploadIcon,
} from "lucide-react";
import { useId, useRef } from "react";
import { useDropzone } from "react-dropzone";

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
import { captureInput, itemTypes, stances } from "@/features/items/schemas";
import type { CaptureContent, CaptureInput } from "@/features/items/schemas";
import { CaptureContentFields } from "@/features/items/ui/components/capture-content-fields";
import { CaptureDestination } from "@/features/items/ui/components/capture-destination";
import { CaptureSourceFields } from "@/features/items/ui/components/capture-source-fields";
import { DuplicateSourceWarning } from "@/features/items/ui/components/duplicate-source-warning";
import {
  captureDefaults,
  captureDraftInput,
  captureDropzoneOptions,
  deriveTitle,
  draftContent,
  fileContent,
  isEmptyContent,
} from "@/features/items/ui/forms/capture-draft";
import type {
  CaptureDraft,
  DraftContent,
} from "@/features/items/ui/forms/capture-draft";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

const useCaptureForm = (
  defaults: CaptureDraft,
  capture: (input: CaptureInput) => Promise<{ id: string; title: string }>,
  onSaved: (item: { id: string; title: string }) => void
) =>
  useForm({
    defaultValues: defaults,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: captureDraftInput },
    onSubmitMeta: { allowDuplicate: false },
    onSubmit: async ({ value, meta }) => {
      const saved = await capture(
        captureInput.parse({
          ...value,
          allowDuplicate: meta.allowDuplicate,
        })
      );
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
  defaults: CaptureDraft;
  onClose: () => void;
  onSaved: (item: { id: string; title: string }) => void;
}) => {
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const saveRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const mutation = useMutation(rpcQuery.items.capture.mutationOptions());
  const duplicate =
    isDefinedError(mutation.error) && mutation.error.code === "CONFLICT"
      ? mutation.error.data
      : null;
  const form = useCaptureForm(defaults, mutation.mutateAsync, onSaved);
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const submissionErrors = useSelector(form.store, (state) => state.errors);
  const setDerivedTitle = (entry: DraftContent) => {
    if (form.getFieldMeta("title")?.isDirty !== true) {
      form.setFieldValue("title", deriveTitle(entry), { dontUpdateMeta: true });
    }
  };
  const appendContent = (entries: DraftContent[]) => {
    const current = form.getFieldValue("content");
    const [first] = current;
    if (first && current.length === 1 && isEmptyContent(first)) {
      form.setFieldValue("content", entries);
      const [entry] = entries;
      if (entry) {
        setDerivedTitle(entry);
      }
    } else {
      form.setFieldValue("content", [...current, ...entries]);
    }
  };
  const addContent = (entry: CaptureContent) => {
    appendContent([draftContent(entry)]);
  };
  const dropzone = useDropzone({
    ...captureDropzoneOptions,
    disabled: isSubmitting || duplicate !== null,
    onDrop: (files, rejections) => {
      if (files.length > 0 && rejections.length === 0) {
        appendContent(files.map(fileContent));
      }
    },
  });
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
        initialFocus={defaults.title ? saveRef : contentRef}
        showCloseButton={!isSubmitting}
      >
        <DialogHeader className="shrink-0 gap-1 border-b px-5 py-4 pr-12">
          <DialogTitle className="text-lg font-semibold">New Item</DialogTitle>
          <DialogDescription>
            Save anything useful to your Library.
          </DialogDescription>
        </DialogHeader>
        <form
          {...dropzone.getRootProps({
            className: "flex min-h-0 flex-1 flex-col",
          })}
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
                        disabled={isSubmitting}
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
                <form.Field name="content" mode="array">
                  {(field) => (
                    <div className="space-y-3">
                      <input
                        {...dropzone.getInputProps({
                          "aria-label": "Choose a file",
                        })}
                      />
                      {field.state.value.map((entry, index) => (
                        <form.Field
                          key={entry.draftId}
                          name={`content[${index}]`}
                        >
                          {(entryField) => (
                            <CaptureContentFields
                              content={entryField.state.value}
                              index={index}
                              disabled={isSubmitting}
                              firstRef={index === 0 ? contentRef : undefined}
                              onChange={(next) => {
                                entryField.handleChange(next);
                                if (index === 0) {
                                  setDerivedTitle(next);
                                }
                              }}
                              onRemove={() => {
                                if (field.state.value.length === 1) {
                                  const blank = captureDefaults("");
                                  field.handleChange(blank.content);
                                  if (
                                    form.getFieldMeta("title")?.isDirty !== true
                                  ) {
                                    form.setFieldValue("title", blank.title, {
                                      dontUpdateMeta: true,
                                    });
                                  }
                                } else {
                                  const [, replacement] = field.state.value;
                                  field.removeValue(index);
                                  if (index === 0 && replacement) {
                                    setDerivedTitle(replacement);
                                  }
                                }
                              }}
                            />
                          )}
                        </form.Field>
                      ))}
                      <div
                        className={cn(
                          "space-y-2 rounded-xl border border-dashed p-3",
                          dropzone.isDragActive && "border-primary bg-accent"
                        )}
                      >
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <UploadIcon aria-hidden="true" className="size-4" />
                          {dropzone.isDragActive
                            ? "Drop files to add them"
                            : "Add another block or drop files here"}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              addContent({ kind: "text", text: "" });
                            }}
                          >
                            <TextIcon aria-hidden="true" />
                            Add text
                          </Button>
                          <Button
                            variant="outline"
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              addContent({ kind: "code", text: "" });
                            }}
                          >
                            <CodeXmlIcon aria-hidden="true" />
                            Add code
                          </Button>
                          <Button
                            variant="outline"
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              addContent({ kind: "link", url: "" });
                            }}
                          >
                            <LinkIcon aria-hidden="true" />
                            Add link
                          </Button>
                          <Button
                            variant="outline"
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              dropzone.open();
                            }}
                          >
                            <FilePlusIcon aria-hidden="true" />
                            Choose file
                          </Button>
                        </div>
                      </div>
                      {dropzone.fileRejections.length > 0 && (
                        <p role="alert" className="text-destructive">
                          {dropzone.fileRejections
                            .flatMap(({ errors }) =>
                              errors.map(({ message }) => message)
                            )
                            .join(" ")}
                        </p>
                      )}
                    </div>
                  )}
                </form.Field>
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
            <Button ref={saveRef} type="submit" disabled={isSubmitting}>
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
