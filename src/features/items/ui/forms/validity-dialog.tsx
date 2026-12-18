import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useId, useState } from "react";
import type { ReactElement, ReactNode } from "react";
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
import { evidenceFields } from "@/features/items/ui/forms/verification-fields";
import { rpcQuery } from "@/lib/orpc/query";

const evidenceFieldSchema = (
  name: keyof VerificationEvidence
): ZodType<string, string> => verificationEvidence.shape[name];

type ValidityAction = "Change Validity" | "Verify" | "Reverify";

const defaults = (
  detail: ItemDetail,
  action: ValidityAction = "Change Validity"
) => {
  const current = action === "Change Validity" ? detail.verification : null;
  const evidence: VerificationEvidence = {
    scope: current?.scope ?? "",
    version: current?.version ?? "",
    conditions: current?.conditions ?? "",
    date: current?.date ?? "",
    notes: current?.notes ?? "",
  };
  const validity: ItemDetail["validity"] =
    action === "Change Validity" ? detail.validity : "verified";
  return { validity, revision: detail.revision, evidence };
};

interface TriggerLook {
  render: ReactElement;
  children?: ReactNode;
}

const sideBySide = ({
  change,
  verify,
}: {
  change: ReactNode;
  verify: ReactNode;
}) => (
  <>
    {change}
    {verify}
  </>
);

// The dialog's two triggers: change Validity, and (re)verify.
const validityTriggers = ({
  id,
  disabled,
  change = {
    render: <Button variant="outline" />,
    children: "Change Validity",
  },
  verify = { render: <Button /> },
  verificationAction,
}: {
  id: string;
  disabled: boolean;
  change?: TriggerLook;
  verify?: TriggerLook;
  verificationAction: string;
}) => ({
  change: (
    <DialogTrigger disabled={disabled} render={change.render}>
      {change.children}
    </DialogTrigger>
  ),
  verify: (
    <DialogTrigger
      id={`${id}-verify`}
      disabled={disabled}
      render={verify.render}
    >
      {verify.children ?? verificationAction}
    </DialogTrigger>
  ),
});

export const ValidityDialog = ({
  detail,
  refreshing,
  change,
  verify,
  renderTriggers,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  // Trigger elements and their placement where the dialog is embedded
  // (Item page Organize tab); defaults are two buttons side by side.
  change?: TriggerLook;
  verify?: TriggerLook;
  renderTriggers?: (triggers: {
    change: ReactNode;
    verify: ReactNode;
  }) => ReactNode;
}) => {
  const hydrated = useHydrated();
  const id = useId();
  const refresh = useInvalidateItemLifecycle(detail.id);
  // Keep the Revision of the Item the owner actually opened the dialog on.
  const [opening, setOpening] = useState<{
    action: ValidityAction;
    values: ReturnType<typeof defaults>;
  } | null>(null);
  const action = opening?.action ?? "Change Validity";
  const submitLabel = action === "Change Validity" ? "Save" : action;
  const verificationAction =
    detail.validity === "needs-reverification" ||
    detail.verification !== null ||
    detail.verificationHistory.length > 0
      ? "Reverify"
      : "Verify";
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
    defaultValues: opening?.values ?? defaults(detail),
    onSubmit: async ({ value, formApi }) => {
      if (action === "Change Validity" && formApi.state.isDefaultValue) {
        return;
      }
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
      setOpening(null);
    },
  });
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const isDefaultValue = useSelector(
    form.store,
    (state) => state.isDefaultValue
  );
  const selectedValidity = useSelector(
    form.store,
    (state) => state.values.validity
  );
  return (
    <Dialog
      open={opening !== null}
      onOpenChange={(next, changes) => {
        if (isSubmitting) {
          changes.cancel();
          return;
        }
        if (next) {
          const nextAction =
            changes.trigger?.id === `${id}-verify`
              ? verificationAction
              : "Change Validity";
          const values = defaults(detail, nextAction);
          form.reset(values);
          mutation.reset();
          setOpening({ action: nextAction, values });
        } else {
          setOpening(null);
        }
      }}
    >
      {(renderTriggers ?? sideBySide)(
        validityTriggers({
          id,
          disabled: !hydrated || refreshing,
          change,
          verify,
          verificationAction,
        })
      )}
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>{action}</DialogTitle>
          <DialogDescription>
            {action === "Change Validity"
              ? "Record technical Validity independently of Maturity and Lifecycle."
              : "Record new verification evidence for the current Content."}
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
          {action === "Change Validity" && (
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
          )}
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
            <Button
              type="submit"
              disabled={
                isSubmitting ||
                refreshing ||
                (action === "Change Validity" && isDefaultValue)
              }
            >
              {isSubmitting ? "Saving…" : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
