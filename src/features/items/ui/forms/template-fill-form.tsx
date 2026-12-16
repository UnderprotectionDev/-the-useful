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
  const [entries, setEntries] = useState(() => new Map<string, string>());
  const [copyFailed, setCopyFailed] = useState(false);
  const { complete, output } = fillTemplate(target, entries);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (complete) {
          setCopyFailed(false);
          void copyOriginal(output)
            .then(onCopied)
            .catch(() => {
              setCopyFailed(true);
            });
        }
      }}
    >
      {target.variables.map(({ name, defaultValue }, index) => (
        <Field key={name}>
          <FieldLabel htmlFor={`${id}-${index}`}>{name}</FieldLabel>
          <Input
            id={`${id}-${index}`}
            autoFocus={autoFocus && index === 0}
            disabled={!hydrated}
            required={defaultValue === undefined}
            placeholder={defaultValue ?? "Required"}
            value={entries.get(name) ?? ""}
            onChange={({ currentTarget: { value } }) => {
              setEntries((previous) => new Map(previous).set(name, value));
            }}
          />
        </Field>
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
        <p role="alert" className="text-destructive">
          Copy failed. Select the filled output to copy it manually.
        </p>
      )}
    </form>
  );
};
