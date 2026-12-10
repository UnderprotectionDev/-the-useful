import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useId, useState } from "react";
import type { ZodType } from "zod";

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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useInvalidateItemLifecycle } from "@/features/items/hooks/use-invalidate-item-lifecycle";
import {
  validities,
  validityLabels,
  verificationEvidence,
} from "@/features/items/schemas";
import type {
  ItemDetail,
  VerificationEvidence,
} from "@/features/items/schemas";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { rpcQuery } from "@/lib/orpc/query";

const evidenceFields = [
  { name: "scope", label: "Verification scope" },
  { name: "version", label: "Version" },
  { name: "conditions", label: "Conditions" },
  { name: "date", label: "Verification date" },
  { name: "notes", label: "Verification notes" },
] as const;

const evidenceFieldSchema = (
  name: keyof VerificationEvidence
): ZodType<string, string> => verificationEvidence.shape[name];

const defaults = (detail: ItemDetail) => {
  const evidence: VerificationEvidence = {
    scope: detail.verification?.scope ?? "",
    version: detail.verification?.version ?? "",
    conditions: detail.verification?.conditions ?? "",
    date: detail.verification?.date ?? "",
    notes: detail.verification?.notes ?? "",
  };
  return { validity: detail.validity, revision: detail.revision, evidence };
};

export const ValidityDialog = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const id = useId();
  const refresh = useInvalidateItemLifecycle(detail.id);
  // Keep the Revision of the Item the owner actually opened the dialog on.
  const [openingDefaults, setOpeningDefaults] = useState<ReturnType<
    typeof defaults
  > | null>(null);
  const mutation = useMutation(
    rpcQuery.items.setValidity.mutationOptions({
      onSuccess: refresh,
      onError: async (error) => {
        if (
          error instanceof ORPCError &&
          (error.code === "CONFLICT" || error.code === "NOT_FOUND")
        ) {
          await refresh();
        }
      },
    })
  );
  const form = useForm({
    defaultValues: openingDefaults ?? defaults(detail),
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync(
        value.validity === "verified"
          ? {
              id: detail.id,
              revision: value.revision,
              validity: value.validity,
              evidence: value.evidence,
            }
          : {
              id: detail.id,
              revision: value.revision,
              validity: value.validity,
            }
      );
      setOpeningDefaults(null);
    },
  });
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const selectedValidity = useSelector(
    form.store,
    (state) => state.values.validity
  );
  return (
    <Dialog
      open={openingDefaults !== null}
      onOpenChange={(next, changes) => {
        if (isSubmitting) {
          changes.cancel();
          return;
        }
        if (next) {
          const snapshot = defaults(detail);
          form.reset(snapshot);
          mutation.reset();
          setOpeningDefaults(snapshot);
        } else {
          setOpeningDefaults(null);
        }
      }}
    >
      <DialogTrigger
        render={<Button variant="outline" disabled={!hydrated || refreshing} />}
      >
        Change Validity
      </DialogTrigger>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>Change Validity</DialogTitle>
          <DialogDescription>
            Record technical Validity independently of Maturity and Lifecycle.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit().catch(() => {
              // Keep the draft and show the mutation error.
            });
          }}
        >
          <form.Field name="validity">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={`${id}-validity`}>Validity</FieldLabel>
                <NativeSelect
                  id={`${id}-validity`}
                  value={field.state.value}
                  disabled={isSubmitting}
                  onChange={(event) => {
                    const validity = validities.find(
                      (entry) => entry === event.target.value
                    );
                    if (validity !== undefined) {
                      field.handleChange(validity);
                    }
                  }}
                >
                  {validities.map((validity) => (
                    <NativeSelectOption key={validity} value={validity}>
                      {validityLabels[validity]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            )}
          </form.Field>
          {selectedValidity === "verified" && (
            <>
              {evidenceFields.map(({ name, label }) => (
                <form.Field
                  key={name}
                  name={`evidence.${name}`}
                  validators={{ onSubmit: evidenceFieldSchema(name) }}
                >
                  {(field) => {
                    const invalid = field.state.meta.errors.length > 0;
                    const props = {
                      id: `${id}-${name}`,
                      value: field.state.value,
                      disabled: isSubmitting,
                      "aria-invalid": invalid,
                      "aria-describedby": invalid
                        ? `${id}-${name}-error`
                        : undefined,
                      onBlur: field.handleBlur,
                      onChange: (
                        event: React.ChangeEvent<
                          HTMLInputElement | HTMLTextAreaElement
                        >
                      ) => {
                        field.handleChange(event.target.value);
                      },
                    };
                    return (
                      <Field data-invalid={invalid}>
                        <FieldLabel htmlFor={props.id}>{label}</FieldLabel>
                        {name === "conditions" || name === "notes" ? (
                          <Textarea {...props} />
                        ) : (
                          <Input
                            {...props}
                            type={name === "date" ? "date" : "text"}
                            required={name === "date" || name === "scope"}
                          />
                        )}
                        <FieldError
                          id={`${id}-${name}-error`}
                          errors={field.state.meta.errors}
                        />
                      </Field>
                    );
                  }}
                </form.Field>
              ))}
              <p className="text-sm text-muted-foreground">
                This records your verification for the stated scope and
                conditions, not a verification performed by the app.
              </p>
            </>
          )}
          {mutation.isError && (
            <p role="alert" className="text-sm text-foreground">
              {lifecycleErrorMessage(
                mutation.error,
                "Unable to update Validity. Try again."
              )}
            </p>
          )}
          <DialogFooter>
            <DialogClose
              render={<Button variant="outline" disabled={isSubmitting} />}
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={isSubmitting || refreshing}>
              {isSubmitting ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
