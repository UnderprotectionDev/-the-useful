import { isDefinedError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import { useDropzone } from "react-dropzone";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { collectionPath } from "@/features/collections/public";
import { captureInput, itemTypes, stances } from "@/features/items/schemas";
import type { CaptureContent } from "@/features/items/schemas";
import { CaptureContentFields } from "@/features/items/ui/components/capture-content-fields";
import {
  captureDefaults,
  captureDraftInput,
  deriveTitle,
  draftContent,
  fileContent,
  isEmptyContent,
} from "@/features/items/ui/components/capture-draft";
import type {
  CaptureDraft,
  DraftContent,
} from "@/features/items/ui/components/capture-draft";
import { DuplicateSourceWarning } from "@/features/items/ui/components/duplicate-source-warning";
import { rpcQuery } from "@/lib/orpc/query";

export const QuickCaptureForm = ({
  defaults,
  onClose,
  onSaved,
}: {
  defaults: CaptureDraft;
  onClose: () => void;
  onSaved: () => void;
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
  const form = useForm({
    defaultValues: defaults,
    validators: { onSubmit: captureDraftInput },
    onSubmitMeta: { allowDuplicate: false },
    onSubmit: async ({ value, meta }) => {
      await mutation.mutateAsync(
        captureInput.parse({
          ...value,
          allowDuplicate: meta.allowDuplicate,
        })
      );
      onSaved();
    },
  });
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
    multiple: true,
    noClick: true,
    noKeyboard: true,
    noPaste: true,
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
        className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
        initialFocus={defaults.title ? saveRef : contentRef}
        onPaste={(event) => {
          const files = [...event.clipboardData.files];
          if (!isSubmitting && duplicate === null && files.length > 0) {
            event.preventDefault();
            appendContent(files.map(fileContent));
          }
        }}
        showCloseButton={!isSubmitting}
      >
        <DialogTitle>New Item</DialogTitle>
        <DialogDescription>Save content to your Library.</DialogDescription>
        <form
          {...dropzone.getRootProps({ className: "space-y-4" })}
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
                />
                {field.state.meta.errors.map((error) => (
                  <p
                    key={error?.message}
                    role="alert"
                    className="text-destructive"
                  >
                    {error?.message}
                  </p>
                ))}
              </div>
            )}
          </form.Field>
          <form.Field name="content" mode="array">
            {(field) => (
              <div className="space-y-2">
                <input
                  {...dropzone.getInputProps({ "aria-label": "Choose a file" })}
                />
                {field.state.value.map((entry, index) => (
                  <form.Field key={entry.draftId} name={`content[${index}]`}>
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
                            if (form.getFieldMeta("title")?.isDirty !== true) {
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
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      addContent({ kind: "text", text: "" });
                    }}
                  >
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
                    Choose file
                  </Button>
                </div>
                {dropzone.fileRejections.length > 0 && (
                  <p role="alert" className="text-destructive">
                    Unable to add files.
                  </p>
                )}
              </div>
            )}
          </form.Field>
          <details className="space-y-3">
            <summary className="cursor-pointer font-medium">
              Source and Notes
            </summary>
            <form.Field name="sources" mode="array">
              {(field) => (
                <div className="space-y-2">
                  {field.state.value.map((source, index) => (
                    <form.Field key={source.draftId} name={`sources[${index}]`}>
                      {(entry) => (
                        <fieldset className="space-y-2 rounded-lg border p-3">
                          <legend>Source {index + 1}</legend>
                          {(
                            ["url", "project", "commit", "document"] as const
                          ).map((key) => (
                            <div className="space-y-1" key={key}>
                              <Label htmlFor={`${source.draftId}-${key}`}>
                                {key === "url"
                                  ? "URL"
                                  : key.charAt(0).toUpperCase() +
                                    key.slice(1)}{" "}
                                {index + 1}
                              </Label>
                              <Input
                                id={`${source.draftId}-${key}`}
                                disabled={isSubmitting}
                                value={entry.state.value[key] ?? ""}
                                onChange={(event) => {
                                  entry.handleChange({
                                    ...entry.state.value,
                                    [key]: event.target.value || undefined,
                                  });
                                }}
                              />
                            </div>
                          ))}
                          <Button
                            variant="outline"
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              field.removeValue(index);
                            }}
                          >
                            Remove Source {index + 1}
                          </Button>
                        </fieldset>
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
          <form.Field name="collectionIds">
            {(field) => (
              <fieldset className="space-y-2">
                <legend className="mb-1 font-medium">Destination</legend>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id={`${id}-inbox`}
                    checked={field.state.value.length === 0}
                    disabled={isSubmitting}
                    onCheckedChange={() => {
                      field.handleChange([]);
                    }}
                  />
                  <Label htmlFor={`${id}-inbox`}>Inbox</Label>
                </div>
                <div className="max-h-32 space-y-3 overflow-y-auto p-1">
                  {collections.map((entry) => (
                    <div key={entry.id} className="flex items-center gap-2">
                      <Checkbox
                        id={`${id}-${entry.id}`}
                        checked={field.state.value.includes(entry.id)}
                        disabled={isSubmitting}
                        onCheckedChange={(checked) => {
                          field.handleChange(
                            checked
                              ? [...field.state.value, entry.id]
                              : field.state.value.filter(
                                  (target) => target !== entry.id
                                )
                          );
                        }}
                      />
                      <Label htmlFor={`${id}-${entry.id}`}>
                        {collectionPath(collections, entry)}
                      </Label>
                    </div>
                  ))}
                </div>
              </fieldset>
            )}
          </form.Field>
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
                    <NativeSelectOption value="">
                      Unspecified
                    </NativeSelectOption>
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
          {submissionErrors.length > 0 && (
            <p role="alert" className="text-destructive">
              Check the content and title, then try again.
            </p>
          )}
          {mutation.isError && !duplicate && (
            <p role="alert" className="text-destructive">
              Unable to save Item. Try again.
            </p>
          )}
          <div className="flex justify-end gap-2">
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
            onCancel={onClose}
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
