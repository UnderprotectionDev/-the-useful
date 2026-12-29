import { useForm, useSelector } from "@tanstack/react-form";
import { useHydrated } from "@tanstack/react-router";
import { CopyIcon } from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fillTemplate } from "@/features/items/content/templates";
import type { TemplateTarget } from "@/features/items/content/templates";
import { copyOriginal } from "@/features/items/ui/components/content/detail-actions";
import { cn } from "@/lib/utils";

export const TemplateFillForm = ({
  target,
  autoFocus = false,
  onCopied,
  palette,
}: {
  target: TemplateTarget;
  autoFocus?: boolean;
  onCopied?: () => void;
  palette?: {
    header: ReactNode;
    back: ReactNode;
    bodyClassName: string;
    footerClassName: string;
  };
}) => {
  const hydrated = useHydrated();
  const id = useId();
  const [copyFailed, setCopyFailed] = useState(false);
  const filled = (answers: string[]) =>
    fillTemplate(
      target,
      new Map(
        target.variables.map(({ name }, index) => [name, answers[index] ?? ""])
      )
    );
  const form = useForm({
    defaultValues: { answers: target.variables.map(() => "") },
    onSubmit: async ({ value }) => {
      const { complete, output } = filled(value.answers);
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
  const answers = useSelector(form.store, (state) => state.values.answers);
  const { complete, output } = filled(answers);
  return (
    <form
      className={palette ? "contents" : "space-y-3"}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      {palette?.back}
      <div
        // The fields already make the scrolling pane keyboard-accessible.
        tabIndex={palette ? -1 : undefined}
        className={cn(
          "space-y-3",
          palette?.bodyClassName,
          palette && "space-y-2 pb-2"
        )}
      >
        {palette?.header}
        {palette && <p className="text-subtle-foreground">Fill variables</p>}
        {target.variables.map(({ name, defaultValue }, index) => (
          <form.Field key={name} name={`answers[${index}]`}>
            {(field) => (
              <Field
                className={
                  palette &&
                  "grid grid-cols-[minmax(3rem,6rem)_1fr] items-baseline gap-x-2 gap-y-0.5"
                }
              >
                <FieldLabel htmlFor={`${id}-${index}`}>{name}</FieldLabel>
                <Input
                  className={cn(
                    palette && "h-8 text-body-sm",
                    palette &&
                      defaultValue !== undefined &&
                      "placeholder:text-foreground"
                  )}
                  id={`${id}-${index}`}
                  aria-describedby={
                    palette && defaultValue !== undefined
                      ? `${id}-${index}-default`
                      : undefined
                  }
                  autoFocus={autoFocus && index === 0}
                  disabled={!hydrated}
                  required={defaultValue === undefined}
                  placeholder={defaultValue ?? "Required"}
                  value={field.state.value}
                  onChange={({ currentTarget: { value } }) => {
                    field.handleChange(value);
                  }}
                />
                {palette && defaultValue !== undefined && (
                  <p
                    id={`${id}-${index}-default`}
                    className="col-start-2 text-caption text-subtle-foreground"
                  >
                    Default: {defaultValue}
                  </p>
                )}
              </Field>
            )}
          </form.Field>
        ))}
        <Field>
          <FieldLabel
            className={palette && "font-normal text-subtle-foreground"}
            htmlFor={`${id}-output`}
          >
            {palette ? "Filled text" : "Filled output"}
          </FieldLabel>
          <Textarea
            className={
              palette &&
              "min-h-[86px] resize-none border-border-raised bg-card p-3 text-body"
            }
            id={`${id}-output`}
            readOnly
            value={output}
          />
        </Field>
        {palette && (
          <p className="text-subtle-foreground">
            The original template doesn’t change.
          </p>
        )}
        {!palette && (
          <Button type="submit" disabled={!hydrated || !complete}>
            <CopyIcon aria-hidden="true" />
            Copy filled text
          </Button>
        )}
        {copyFailed && (
          <p role="alert" className="text-foreground">
            Copy failed. Select the filled output to copy it manually.
          </p>
        )}
      </div>
      {palette && (
        <div className={palette.footerClassName}>
          <Button
            size="lg"
            type="submit"
            aria-label="Copy filled text"
            disabled={!hydrated || !complete}
          >
            <CopyIcon aria-hidden="true" />
            Copy
          </Button>
        </div>
      )}
    </form>
  );
};
