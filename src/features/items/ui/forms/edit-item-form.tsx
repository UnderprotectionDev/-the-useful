import { useSelector } from "@tanstack/react-form";
import { createClientOnlyFn } from "@tanstack/react-start";
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";

import { PageColumns } from "@/components/layout/page-columns";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { isTextMediaType } from "@/features/assets/public";
import { assetReferences } from "@/features/items/content/serialization";
import { useEditItemForm } from "@/features/items/hooks/use-edit-item-form";
import { itemTypes, stanceLabels, stances } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { CaptureSourceFields } from "@/features/items/ui/components/capture-source-fields";

const SharedEditor = lazy(
  createClientOnlyFn(
    async () =>
      await import("@/features/items/ui/components/editor/shared-editor.client")
  )
);
const SourceFiles = lazy(
  createClientOnlyFn(
    async () =>
      await import("@/features/items/ui/components/editor/source-files.client")
  )
);

const textFields = [
  { name: "description", label: "Description" },
  { name: "notes", label: "Notes" },
  { name: "usage", label: "Usage" },
  { name: "scope", label: "Scope" },
  { name: "compatibility", label: "Compatibility" },
] as const;

export const EditItemForm = ({
  detail,
  onClose,
}: {
  detail: ItemDetail;
  onClose: () => void;
}) => {
  const {
    form,
    editor,
    initialContent,
    busy,
    conflict,
    failed,
    save,
    discard,
    blocker,
    contentChanged,
    fileChanged,
  } = useEditItemForm(detail, onClose);
  const [ready, setReady] = useState(false);
  const [showSourceFiles, setShowSourceFiles] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const prefix = useId();
  const errors = useSelector(form.store, (state) => state.errors);
  const sourceFiles = [
    ...new Map(
      assetReferences(initialContent.document)
        .filter(({ mediaType }) => isTextMediaType(mediaType))
        .map((file) => [file.assetId, file])
    ).values(),
  ];
  const [activeSourceIds, setActiveSourceIds] = useState(
    () => new Set(sourceFiles.map(({ assetId }) => assetId))
  );
  useEffect(() => {
    titleRef.current?.focus();
  }, []);
  let saveStatus = "Saved";
  if (failed) {
    saveStatus = "Save failed";
  } else if (busy) {
    saveStatus = "Saving…";
  } else if (errors.length > 0) {
    saveStatus = "Unsaved changes";
  }
  return (
    <form
      aria-label="Edit Item"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!conflict && ready) {
          save(true);
        }
      }}
    >
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b bg-background py-3">
        <div>
          <h1 className="text-2xl font-semibold">Edit Item</h1>
          <p className="text-sm text-muted-foreground">
            Changes save automatically.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <output className="text-sm text-muted-foreground">
            {saveStatus}
          </output>
          <Button
            type="submit"
            disabled={!ready || conflict || blocker.status === "blocked"}
          >
            {failed ? "Retry and finish" : "Done"}
          </Button>
        </div>
      </header>
      {failed && (
        <div className="space-y-2 rounded-md border border-destructive p-3">
          <p role="alert" className="text-foreground">
            {conflict
              ? "Item changed in another session. Your changes have not been saved."
              : "Unable to save Item. Your edits are still here."}
          </p>
          <Button
            variant="outline"
            type="button"
            disabled={busy}
            onClick={() => {
              void discard();
            }}
          >
            Discard edits and reload
          </Button>
        </div>
      )}
      {errors.length > 0 && (
        <p role="alert" className="text-sm text-foreground">
          Check the title, Source information and Content before saving.
        </p>
      )}
      {blocker.status === "blocked" && (
        <div className="space-y-2 rounded-md border p-3">
          <p role="alert">
            Item has unsaved changes. Stay to finish saving or leave and discard
            unpublished edits.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                blocker.reset();
              }}
            >
              Stay here
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                blocker.proceed();
              }}
            >
              Leave page
            </Button>
          </div>
        </div>
      )}
      {detail.validity === "verified" && (
        <form.Field name="preserveVerification">
          {(field) => (
            <div className="space-y-2 rounded-md border p-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`${prefix}-preserve-verification`}
                  checked={field.state.value}
                  aria-describedby={`${prefix}-verification-help`}
                  onCheckedChange={field.handleChange}
                />
                <Label htmlFor={`${prefix}-preserve-verification`}>
                  Preserve verification for writing corrections only
                </Label>
              </div>
              <p
                id={`${prefix}-verification-help`}
                className="text-sm text-muted-foreground"
              >
                Select before correcting wording without changing its meaning.
                Changes to code, source files, Sources or Compatibility always
                require reverification.
              </p>
            </div>
          )}
        </form.Field>
      )}
      <PageColumns>
        <section aria-label="Edit Content" className="min-w-0 space-y-4">
          <form.Field name="title">
            {(field) => (
              <div className="space-y-1">
                <Label htmlFor={`${prefix}-title`}>Title</Label>
                <Input
                  ref={titleRef}
                  id={`${prefix}-title`}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                />
              </div>
            )}
          </form.Field>
          <Suspense fallback={<p>Loading Content editor…</p>}>
            <SharedEditor
              ref={editor}
              initial={initialContent}
              disabled={false}
              onReady={() => {
                setReady(true);
              }}
              onChange={(document) => {
                if (document) {
                  const refs = new Set(
                    assetReferences(document).map(({ assetId }) => assetId)
                  );
                  setActiveSourceIds((previous) =>
                    previous.size === refs.size &&
                    [...previous].every((id) => refs.has(id))
                      ? previous
                      : refs
                  );
                }
                contentChanged();
              }}
            />
          </Suspense>
          {sourceFiles.length > 0 &&
            (showSourceFiles ? (
              <Suspense fallback={<p>Loading source file editor…</p>}>
                <SourceFiles
                  files={sourceFiles}
                  activeIds={activeSourceIds}
                  onChange={fileChanged}
                />
              </Suspense>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowSourceFiles(true);
                }}
              >
                Edit source files
              </Button>
            ))}
        </section>
        <aside aria-label="Edit properties" className="min-w-0 space-y-4">
          <form.Field name="itemType">
            {(field) => (
              <div className="space-y-1">
                <Label htmlFor={`${prefix}-type`}>Item type</Label>
                <NativeSelect
                  id={`${prefix}-type`}
                  className="w-full"
                  value={field.state.value ?? ""}
                  onChange={(event) => {
                    field.handleChange(
                      itemTypes.find((type) => type === event.target.value) ??
                        null
                    );
                  }}
                >
                  <NativeSelectOption value="">Unspecified</NativeSelectOption>
                  {itemTypes.map((type) => (
                    <NativeSelectOption key={type} value={type}>
                      {type}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            )}
          </form.Field>
          <form.Field name="stance">
            {(field) => (
              <div className="space-y-1">
                <Label htmlFor={`${prefix}-stance`}>Stance</Label>
                <NativeSelect
                  id={`${prefix}-stance`}
                  className="w-full"
                  aria-describedby={`${prefix}-stance-help`}
                  value={field.state.value}
                  onChange={(event) => {
                    const stance = stances.find(
                      (value) => value === event.target.value
                    );
                    if (stance !== undefined) {
                      field.handleChange(stance);
                    }
                  }}
                >
                  {stances.map((stance) => (
                    <NativeSelectOption key={stance} value={stance}>
                      {stanceLabels[stance]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <p
                  id={`${prefix}-stance-help`}
                  className="text-xs text-muted-foreground"
                >
                  For a Rule, specify where it applies in Scope.
                </p>
              </div>
            )}
          </form.Field>
          {textFields.map(({ name, label }) => (
            <form.Field key={name} name={name}>
              {(field) => (
                <div className="space-y-1">
                  <Label htmlFor={`${prefix}-${name}`}>{label}</Label>
                  <Textarea
                    id={`${prefix}-${name}`}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                    }}
                  />
                </div>
              )}
            </form.Field>
          ))}
          <form.Field name="tags">
            {(field) => (
              <div className="space-y-1">
                <Label htmlFor={`${prefix}-tags`}>Tags</Label>
                <Input
                  id={`${prefix}-tags`}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  Separate Tags with commas.
                </p>
              </div>
            )}
          </form.Field>
          <form.Field name="sources" mode="array">
            {(field) => (
              <div className="space-y-2">
                <h2 className="text-lg font-semibold">Source</h2>
                {field.state.value.map((source, index) => (
                  <form.Field key={source.draftId} name={`sources[${index}]`}>
                    {(entry) => (
                      <CaptureSourceFields
                        source={entry.state.value}
                        index={index}
                        disabled={false}
                        onChange={(next) => {
                          entry.handleChange({
                            ...entry.state.value,
                            ...next,
                            draftId: entry.state.value.draftId,
                          });
                        }}
                        onRemove={() => {
                          field.removeValue(index);
                        }}
                      />
                    )}
                  </form.Field>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    field.pushValue({
                      draftId: crypto.randomUUID(),
                      url: undefined,
                      project: undefined,
                      commit: undefined,
                      document: undefined,
                    });
                  }}
                >
                  Add Source
                </Button>
              </div>
            )}
          </form.Field>
        </aside>
      </PageColumns>
    </form>
  );
};
