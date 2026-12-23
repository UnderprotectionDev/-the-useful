import { createClientOnlyFn } from "@tanstack/react-start";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import type { RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCollectionDate } from "@/features/collections/guidance-schemas";
import type {
  CollectionGuidanceDetail,
  GuidanceReference,
} from "@/features/collections/guidance-schemas";
import { useCollectionGuidanceForm } from "@/features/collections/hooks/use-collection-guidance-form";
import {
  CollectionSheetBody,
  CollectionSheetFooter,
} from "@/features/collections/ui/components/collection-sheet";
import { GuidanceReferenceCard } from "@/features/collections/ui/components/guidance-reference-card";
import { GuidanceReferencePicker } from "@/features/collections/ui/components/guidance-reference-picker";
import { preloadable } from "@/lib/preloadable";

const [NotesEditor] = preloadable(
  createClientOnlyFn(
    async () => await import("./collection-notes-editor.client")
  )
);

const textFields = [
  { name: "purpose", label: "Purpose" },
  { name: "description", label: "Description" },
] as const;

const guidanceInputHeights = {
  purpose: "min-h-11",
  description: "min-h-16",
};

export const CollectionGuidanceForm = ({
  id,
  guidance,
  onClose,
  cancelEditRef,
}: {
  id: string;
  guidance: CollectionGuidanceDetail;
  onClose: () => void;
  cancelEditRef: RefObject<(() => void) | null>;
}) => {
  const prefix = useId();
  const [added, setAdded] = useState<GuidanceReference[]>([]);
  const purposeRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    purposeRef.current?.focus();
  }, []);
  const { form, waiting, busy, conflict, failed, save, discard, blocker } =
    useCollectionGuidanceForm({ id, guidance, onClose });
  const date = formatCollectionDate(guidance.createdAt);
  let saveStatus = busy ? "Saving…" : "Saved";
  if (waiting) {
    saveStatus = "Unsaved changes";
  }
  useEffect(() => {
    cancelEditRef.current = () => {
      if (!busy && !failed) {
        onClose();
      }
    };
    return () => {
      cancelEditRef.current = null;
    };
  }, [busy, cancelEditRef, failed, onClose]);
  return (
    <form
      aria-label="Edit Collection guidance"
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (!conflict && blocker.status === "idle") {
          save();
        }
      }}
    >
      <CollectionSheetBody className="space-y-[18px]">
        {textFields.map(({ name, label }) => (
          <form.Field key={name} name={name}>
            {(field) => {
              const fieldId = `${prefix}-${name}`;
              return (
                <div className="space-y-2">
                  <Label htmlFor={fieldId}>{label}</Label>
                  <Textarea
                    ref={name === "purpose" ? purposeRef : undefined}
                    id={fieldId}
                    name={field.name}
                    className={guidanceInputHeights[name]}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                    }}
                  />
                  {name === "purpose" && (
                    <p className="text-xs text-muted-foreground">
                      One sentence: what belongs here.
                    </p>
                  )}
                </div>
              );
            }}
          </form.Field>
        ))}
        <div className="space-y-2">
          <p className="text-label">Notes</p>
          <Suspense fallback={<output>Loading Notes editor…</output>}>
            <form.Field name="richNotes">
              {(notesField) => (
                <form.Field name="noteItemIds">
                  {(field) => {
                    const selected = field.state.value ?? [];
                    const byId = new Map(
                      [...added, ...guidance.noteItems].map((entry) => [
                        entry.id,
                        entry,
                      ])
                    );
                    return (
                      <NotesEditor
                        initial={guidance.notesDocument}
                        notes={guidance.notes}
                        onChange={(document, plain) => {
                          form.setFieldValue("notes", plain);
                          notesField.handleChange(JSON.stringify(document));
                        }}
                        actions={
                          <GuidanceReferencePicker
                            selected={selected}
                            onAdd={(entry) => {
                              setAdded((previous) => [...previous, entry]);
                              field.handleChange([...selected, entry.id]);
                            }}
                          />
                        }
                      >
                        {selected.length > 0 && (
                          <div className="px-4 pb-3">
                            {selected.map((itemId) => {
                              const entry = byId.get(itemId);
                              return (
                                entry && (
                                  <GuidanceReferenceCard
                                    key={itemId}
                                    entry={entry}
                                    onRemove={() => {
                                      field.handleChange(
                                        selected.filter(
                                          (value) => value !== itemId
                                        )
                                      );
                                    }}
                                  />
                                )
                              );
                            })}
                          </div>
                        )}
                      </NotesEditor>
                    );
                  }}
                </form.Field>
              )}
            </form.Field>
          </Suspense>
        </div>
        {date !== undefined && (
          <p className="text-xs text-muted-foreground">
            Created by {guidance.origin?.name ?? "you"} on{" "}
            <time dateTime={guidance.createdAt ?? undefined}>{date}</time>
          </p>
        )}
        {failed && (
          <p role="alert" className="text-sm text-foreground">
            {conflict
              ? "Guidance changed in another session. Your edits have not been saved."
              : "Unable to save. Your edits are still here."}
          </p>
        )}
        {blocker.status === "blocked" && (
          <div className="space-y-2 rounded-md border p-3">
            <p role="alert">
              Guidance has unsaved changes. Stay to finish saving, or leave when
              saving has stopped.
            </p>
            <div className="flex flex-wrap gap-2">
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
      </CollectionSheetBody>
      <CollectionSheetFooter
        summary={
          <output className="text-body-sm text-muted-foreground">
            {failed ? "Save failed" : saveStatus}
            <span className="pl-3 text-xs">Changes save automatically.</span>
          </output>
        }
      >
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={busy || failed || blocker.status === "blocked"}
          onClick={onClose}
        >
          Cancel
        </Button>
        {failed && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={busy || blocker.status === "blocked"}
            onClick={() => {
              void discard();
            }}
          >
            Discard edits and reload
          </Button>
        )}
        <Button
          type="submit"
          size="lg"
          disabled={conflict || blocker.status === "blocked"}
        >
          {failed ? "Retry" : "Save guidance"}
        </Button>
      </CollectionSheetFooter>
    </form>
  );
};
