import { useForm, useSelector } from "@tanstack/react-form";
import { useHydrated } from "@tanstack/react-router";
import { CopyIcon } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fillTemplate } from "@/features/items/content/templates";
import type { TemplateTarget } from "@/features/items/content/templates";
import { copyOriginal } from "@/features/items/ui/components/content/detail-actions";

const noEntries: Record<string, string> = {};

export const TemplateFillForm = ({
  target,
  autoFocus = false,
  onCopied,
}: {
  target: TemplateTarget;
  autoFocus?: boolean;
  onCopied?: () => void;
}) => {
  const hydrated = useHydrated();
  const id = useId();
  const [copyFailed, setCopyFailed] = useState(false);
  const form = useForm({
    defaultValues: noEntries,
    onSubmit: async ({ value }) => {
      const { complete, output } = fillTemplate(
        target,
        new Map(Object.entries(value))
      );
      if (!complete) {
        return;
      }
      setCopyFailed(false);
      try {
        await copyOriginal(output);
        onCopied?.();
      } catch {
        setCopyFailed(true);
      }
    },
  });
  const values = useSelector(form.store, (state) => state.values);
  const { complete, output } = fillTemplate(
    target,
    new Map(Object.entries(values))
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      {target.variables.map(({ name, defaultValue }, index) => (
        <form.Field key={name} name={name}>
          {(field) => (
            <Field>
              <FieldLabel htmlFor={`${id}-${index}`}>{name}</FieldLabel>
              <Input
                id={`${id}-${index}`}
                autoFocus={autoFocus && index === 0}
                disabled={!hydrated}
                required={defaultValue === undefined}
                placeholder={defaultValue ?? "Required"}
                value={field.state.value}
                onChange={({ currentTarget: { value } }) => {
                  field.handleChange(value);
                }}
              />
            </Field>
          )}
        </form.Field>
      ))}
      <Field>
        <FieldLabel htmlFor={`${id}-output`}>Filled output</FieldLabel>
        <Textarea id={`${id}-output`} readOnly value={output} />
      </Field>
      <Button type="submit" disabled={!hydrated || !complete}>
        <CopyIcon aria-hidden="true" />
        Copy filled text
      </Button>
      {copyFailed && (
        <p role="alert" className="text-foreground">
          Copy failed. Select the filled output to copy it manually.
        </p>
      )}
    </form>
  );
};
