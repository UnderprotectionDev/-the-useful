import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { CalendarIcon, RotateCw, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import type { ZodType } from "zod";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { verificationEvidence } from "@/features/items/schemas";
import type {
  ItemDetail,
  VerificationEvidence,
} from "@/features/items/schemas";
import { DiscardDraftDialog } from "@/features/items/ui/components/discard-draft-dialog";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { focusFirstInvalid } from "@/lib/focus-invalid";
import { rpcQuery } from "@/lib/orpc/query";
import {
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";
import { cn } from "@/lib/utils";

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const shortDayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

// A picked calendar day as the stored ISO date (the owner's own day).
const isoDay = (day: Date) =>
  [
    day.getFullYear(),
    String(day.getMonth() + 1).padStart(2, "0"),
    String(day.getDate()).padStart(2, "0"),
  ].join("-");

const localDay = (iso: string) => {
  const [year = 0, month = 1, day = 1] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const evidenceFieldSchema = (
  name: keyof VerificationEvidence
): ZodType<string, string> => verificationEvidence.shape[name];

// The basis a new check replaces: the current one, else the latest retired.
export const lastVerification = (detail: ItemDetail) =>
  detail.verification ?? detail.verificationHistory[0] ?? null;

export const verificationAction = (detail: ItemDetail) =>
  detail.validity === "needs-reverification" ||
  lastVerification(detail) !== null
    ? "Reverify"
    : "Verify";

const checker = (origin: ItemDetail["origin"]) =>
  origin === "user" ? "you" : origin.slice(origin.indexOf(":") + 1);

const fields = [
  {
    name: "version",
    label: "Version you checked",
    placeholder: "For example: React 19.2",
  },
  {
    name: "date",
    label: "Date checked",
    placeholder: "",
  },
  {
    name: "scope",
    label: "Where did you check it?",
    placeholder: "For example: Marketing site pricing cards",
  },
  {
    name: "conditions",
    label: "Conditions",
    placeholder: "For example: font has tabular figures.",
  },
  {
    name: "notes",
    label: "What did you observe?",
    placeholder: "For example: card widths hold between periods.",
  },
] as const;

const DateField = ({
  id,
  value,
  disabled,
  invalid,
  describedBy,
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  invalid: boolean;
  describedBy?: string;
  onChange: (value: string) => void;
}) => {
  const [open, setOpen] = useState(false);
  const selected = value === "" ? undefined : localDay(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className="flex h-8 w-full items-center gap-2 rounded-sm border border-border-strong bg-background px-3 text-left text-label outline-none hover:border-ring focus-visible:focus-ring disabled:opacity-disabled aria-invalid:border-destructive"
      >
        <CalendarIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
        <span
          className={cn(
            "font-mono",
            value === "" && "font-sans text-muted-foreground"
          )}
        >
          {value === "" ? "Choose a date" : dayFormat.format(new Date(value))}
        </span>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Date checked"
        className="w-auto p-2"
      >
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          disabled={(day) => day.getTime() > Date.now()}
          onSelect={(day) => {
            if (day !== undefined) {
              onChange(isoDay(day));
              setOpen(false);
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
};

const Hint = ({ id, children }: { id: string; children: ReactNode }) => (
  <p id={id} className="text-caption text-subtle-foreground">
    {children}
  </p>
);

// Verify / Reverify Item (Paper 07.4): the owner records what they checked,
// where and on which version. The previous basis stays in history.
// Mount it with a new `key` for each opening: the form starts blank and keeps
// the Revision the Item had when the owner opened it.
export const VerifyDialog = ({
  detail,
  open,
  onOpenChange,
  refreshing,
}: {
  detail: ItemDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  refreshing: boolean;
}) => {
  const id = useId();
  const versionRef = useRef<HTMLInputElement>(null);
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  const action = verificationAction(detail);
  const last = lastVerification(detail);
  const mutation = useMutation(
    rpcQuery.items.setValidity.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: refreshOutdated,
    })
  );
  const blank = () => ({
    // Keep the Revision of the Item the owner opened the dialog on.
    revision: detail.revision,
    evidence: {
      scope: "",
      version: "",
      conditions: "",
      date: isoDay(new Date()),
      notes: "",
    } satisfies VerificationEvidence,
  });
  const form = useForm({
    defaultValues: blank(),
    onSubmitInvalid: focusFirstInvalid,
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync({
        id: detail.id,
        revision: value.revision,
        validity: "verified",
        evidence: value.evidence,
      });
      onOpenChange(false);
    },
  });
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const untouched = useSelector(form.store, (state) => state.isDefaultValue);
  const [confirming, setConfirming] = useState(false);
  // "Last time: …" under each field when reverifying.
  const lastTime = (name: keyof VerificationEvidence): string | undefined => {
    if (last === null || action === "Verify" || last[name] === "") {
      return undefined;
    }
    if (name === "version") {
      return `Last time: ${last.version}, checked by ${checker(last.origin)}`;
    }
    return name === "date"
      ? `Last time: ${dayFormat.format(new Date(last.date))}.`
      : `Last time: ${last[name]}`;
  };
  const needsReverification = detail.validity === "needs-reverification";
  const field = (name: (typeof fields)[number]["name"]) => {
    const { label, placeholder } = fields.find(
      (entry) => entry.name === name
    ) ?? { label: name, placeholder: "" };
    return (
      <form.Field
        key={name}
        name={`evidence.${name}`}
        validators={{ onSubmit: evidenceFieldSchema(name) }}
      >
        {(state) => {
          const invalid = state.state.meta.errors.length > 0;
          const hint =
            name === "date"
              ? [lastTime("date"), "Today unless you checked earlier."]
                  .filter(Boolean)
                  .join(" ")
              : lastTime(name);
          const describedBy =
            [
              invalid ? `${id}-${name}-error` : undefined,
              hint === undefined ? undefined : `${id}-${name}-hint`,
            ]
              .filter(Boolean)
              .join(" ") || undefined;
          const props = {
            id: `${id}-${name}`,
            value: state.state.value,
            placeholder,
            disabled: isSubmitting,
            "aria-invalid": invalid,
            "aria-describedby": describedBy,
            onBlur: state.handleBlur,
            onChange: (
              event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
            ) => {
              state.handleChange(event.target.value);
            },
          };
          return (
            <Field data-invalid={invalid} className="min-w-0 flex-1 gap-1.5">
              <FieldLabel htmlFor={props.id} className="text-label font-medium">
                {label}
              </FieldLabel>
              {name === "date" && (
                <DateField
                  id={props.id}
                  value={state.state.value}
                  disabled={isSubmitting}
                  invalid={invalid}
                  describedBy={describedBy}
                  onChange={state.handleChange}
                />
              )}
              {(name === "conditions" || name === "notes") && (
                <Textarea
                  {...props}
                  className="h-16 min-h-16 px-2.5 text-body-sm/[19px] placeholder:text-subtle-foreground"
                />
              )}
              {(name === "version" || name === "scope") && (
                <Input
                  {...props}
                  ref={name === "version" ? versionRef : undefined}
                  required={name === "scope"}
                  className={cn(
                    "placeholder:font-sans placeholder:text-subtle-foreground",
                    name === "version" && "font-mono"
                  )}
                />
              )}
              <FieldError
                id={`${id}-${name}-error`}
                errors={state.state.meta.errors}
              />
              {hint !== undefined && (
                <Hint id={`${id}-${name}-hint`}>{hint}</Hint>
              )}
            </Field>
          );
        }}
      </form.Field>
    );
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next, changes) => {
        if (isSubmitting) {
          changes.cancel();
          return;
        }
        if (!next && !untouched) {
          changes.cancel();
          setConfirming(true);
          return;
        }
        onOpenChange(next);
      }}
    >
      <DialogContent
        forceOverlay
        initialFocus={versionRef}
        showCloseButton={false}
        className="flex max-h-[calc(100dvh-2rem)] w-[min(760px,calc(100%-2rem))] max-w-none flex-col gap-0 overflow-hidden rounded-lg border border-border-raised bg-card p-0 shadow-[0_24px_64px_#00000066] sm:max-w-none"
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-divider pr-3.5 pl-6">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <DialogTitle className="text-title/[22px] font-semibold tracking-title">
              {action} Item
            </DialogTitle>
            <DialogDescription className="truncate text-body-sm/[18px] text-subtle-foreground">
              For{" "}
              <span className="font-medium text-muted-foreground">
                {detail.title}
              </span>
              {detail.itemType !== null && ` · ${detail.itemType}`}
            </DialogDescription>
          </div>
          <DialogClose
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close"
                className="text-subtle-foreground"
                disabled={isSubmitting}
              />
            }
          >
            <X aria-hidden="true" className="size-4" />
          </DialogClose>
        </div>
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit().catch(() => {
              // Keep the draft and show the mutation error.
            });
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pt-5 pb-6">
            {needsReverification && (
              <div className="flex flex-col gap-3">
                <p className="flex items-center gap-2 text-label font-semibold">
                  <RotateCw
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-warning"
                  />
                  Needs reverification
                </p>
                {last === null ? (
                  <p className="text-body-sm/[19px] text-muted-foreground">
                    No previous verification is recorded.
                  </p>
                ) : (
                  <div className="flex items-start gap-2.5 pt-1">
                    <Checkbox
                      id={`${id}-keep`}
                      disabled
                      checked={false}
                      aria-describedby={`${id}-keep-help`}
                      className="mt-px"
                    />
                    <div className="flex flex-1 flex-col gap-0.5">
                      <label
                        htmlFor={`${id}-keep`}
                        className="text-label font-medium opacity-disabled"
                      >
                        Keep the {shortDayFormat.format(new Date(last.date))}{" "}
                        verification
                      </label>
                      <p
                        id={`${id}-keep-help`}
                        className="text-body-sm/[19px] text-muted-foreground"
                      >
                        The previous check is in history. Record a new check for
                        the current version.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div
              className={cn(
                "flex flex-col gap-4",
                needsReverification && "border-t border-divider pt-5"
              )}
            >
              <div className="flex flex-col gap-4 sm:flex-row">
                {field("version")}
                {field("date")}
              </div>
              {field("scope")}
              <div className="flex flex-col gap-4 sm:flex-row">
                {field("conditions")}
                {field("notes")}
              </div>
            </div>
            {mutation.isError && (
              <p role="alert" className="text-label">
                {lifecycleErrorMessage(
                  mutation.error,
                  "Unable to save the verification. Try again."
                )}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-stretch gap-3 border-t border-divider py-4 pr-5 pl-6 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <p className="min-w-0 flex-1 text-body-sm/[19px] text-muted-foreground">
              {action === "Verify" || last === null
                ? "Saved with Origin: you. Validity becomes Verified."
                : `Saved with Origin: you. The ${shortDayFormat.format(
                    new Date(last.date)
                  )} basis stays in history.`}
            </p>
            <div className="flex shrink-0 justify-end gap-4">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="border-border font-semibold"
                disabled={isSubmitting}
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="lg"
                className="px-5 font-bold"
                disabled={isSubmitting || refreshing}
              >
                {isSubmitting ? "Saving…" : action}
              </Button>
            </div>
          </div>
        </form>
        <DiscardDraftDialog
          open={confirming}
          onOpenChange={setConfirming}
          onDiscard={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
};
