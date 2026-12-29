import { useForm, useSelector } from "@tanstack/react-form";
import { useHydrated } from "@tanstack/react-router";
import { FilePlus2, Info } from "lucide-react";
import { useId, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  fillTemplateDocument,
  hasCodeVariables,
} from "@/features/items/content/template-document";
import {
  readTemplateDocumentVariables,
  templateValues,
} from "@/features/items/content/templates";
import type { ItemDetail } from "@/features/items/schemas";
import { captureIntent } from "@/features/items/ui/forms/lazy-quick-capture-form";
import { useCreateFromTemplate } from "@/features/items/ui/forms/template-item-drafts";

// Create Item for a template that also holds code, links or files: one form
// for the whole document. The answers outlive the dialog, so closing it or the
// draft loses nothing.
export const MixedTemplateForm = ({ detail }: { detail: ItemDetail }) => {
  const hydrated = useHydrated();
  const id = useId();
  const createFromTemplate = useCreateFromTemplate();
  const [open, setOpen] = useState(false);
  const variables = readTemplateDocumentVariables(detail.content);
  // Answers are numbered: a variable name is not a safe field path.
  const answered = (answers: string[]) =>
    new Map(variables.map(({ name }, index) => [name, answers[index] ?? ""]));
  const completeWith = (answers: ReadonlyMap<string, string>) =>
    ![...templateValues(variables, answers).values()].includes(undefined);
  const form = useForm({
    defaultValues: { answers: variables.map(() => "") },
    onSubmit: ({ value }) => {
      const answers = answered(value.answers);
      if (!completeWith(answers)) {
        return;
      }
      setOpen(false);
      createFromTemplate(detail, fillTemplateDocument(detail.content, answers));
    },
  });
  const complete = useSelector(form.store, ({ values }) =>
    completeWith(answered(values.answers))
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" disabled={!hydrated} {...captureIntent} />
        }
      >
        <FilePlus2 aria-hidden="true" className="size-3.5" />
        <span className="max-sm:sr-only">Create Item</span>
      </DialogTrigger>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden border border-border-raised p-0 sm:max-w-md">
        <DialogHeader className="shrink-0 gap-1 border-b border-divider py-4 pr-12 pl-5">
          <DialogTitle>Fill variables</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {detail.title} · The original template doesn’t change.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <FieldGroup className="min-h-0 gap-4 overflow-y-auto p-5">
            {variables.map(({ name, defaultValue }, index) => (
              <form.Field key={name} name={`answers[${index}]`}>
                {(field) => (
                  <Field className="gap-1.5">
                    <FieldLabel
                      htmlFor={`${id}-${index}`}
                      className="wrap-anywhere"
                    >
                      {name}
                    </FieldLabel>
                    <Input
                      id={`${id}-${index}`}
                      required={defaultValue === undefined}
                      placeholder={defaultValue ?? "Required"}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={({ currentTarget: { value } }) => {
                        field.handleChange(value);
                      }}
                    />
                  </Field>
                )}
              </form.Field>
            ))}
            {hasCodeVariables(detail.content.doc) && (
              <Alert role="note" variant="info">
                <Info aria-hidden="true" />
                <AlertDescription>
                  Variables inside code aren’t filled. Code is copied unchanged.
                </AlertDescription>
              </Alert>
            )}
          </FieldGroup>
          <DialogFooter className="shrink-0 border-t border-divider px-5 py-4">
            <DialogClose render={<Button variant="outline" size="lg" />}>
              Cancel
            </DialogClose>
            <Button type="submit" size="lg" disabled={!complete}>
              Create Item
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
