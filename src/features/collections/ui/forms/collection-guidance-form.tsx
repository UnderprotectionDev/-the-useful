import { useEffect, useId, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCollectionGuidanceForm } from "@/features/collections/hooks/use-collection-guidance-form";
import type { CollectionGuidance } from "@/features/collections/schemas";

const fields = [
  { name: "purpose", label: "Purpose" },
  { name: "description", label: "Description" },
  { name: "notes", label: "Notes" },
] as const;

export const CollectionGuidanceForm = ({
  id,
  guidance,
  onClose,
}: {
  id: string;
  guidance: CollectionGuidance;
  onClose: () => void;
}) => {
  const prefix = useId();
  const purposeRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    purposeRef.current?.focus();
  }, []);
  const { form, busy, conflict, failed, save, discard, blocker } =
    useCollectionGuidanceForm({ id, guidance, onClose });
  const saveStatus = busy ? "Saving…" : "Saved";
  return (
    <form
      aria-label="Edit Collection guidance"
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!conflict && blocker.status === "idle") {
          save();
        }
      }}
    >
      <p className="text-sm text-muted-foreground">
        Changes save automatically.
      </p>
      {fields.map(({ name, label }) => (
        <form.Field key={name} name={name}>
          {(field) => {
            const fieldId = `${prefix}-${name}`;
            const error = field.state.meta.errors[0]?.message;
            return (
              <div className="space-y-1">
                <Label htmlFor={fieldId}>{label}</Label>
                <Textarea
                  ref={name === "purpose" ? purposeRef : undefined}
                  id={fieldId}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                  aria-invalid={error !== undefined}
                  aria-describedby={
                    error === undefined ? undefined : `${fieldId}-error`
                  }
                />
                {error !== undefined && (
                  <p
                    id={`${fieldId}-error`}
                    role="alert"
                    className="text-sm text-destructive"
                  >
                    {error}
                  </p>
                )}
              </div>
            );
          }}
        </form.Field>
      ))}
      <output className="text-sm text-muted-foreground">
        {failed ? "Save failed" : saveStatus}
      </output>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {conflict
            ? "Guidance changed in another session. Your edits have not been saved."
            : "Unable to save. Your edits are still here."}
        </p>
      )}
      {blocker.status === "blocked" && (
        <div className="space-y-2 rounded-lg border p-3">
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
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={conflict || blocker.status === "blocked"}
        >
          {failed ? "Retry" : "Save"}
        </Button>
        {failed && (
          <Button
            type="button"
            variant="outline"
            disabled={busy || blocker.status === "blocked"}
            onClick={() => {
              void discard();
            }}
          >
            Discard edits and reload
          </Button>
        )}
      </div>
    </form>
  );
};
