import { useMutation } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import {
  Bot,
  ChevronDown,
  ChevronLeft,
  Lock,
  Minus,
  RotateCcw,
  RotateCw,
  Shield,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useItemUpdate } from "@/features/items/hooks/use-item-update";
import {
  stanceLabels,
  stances,
  validities,
  validityLabels,
} from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import {
  lastVerification,
  verificationAction,
  VerifyDialog,
} from "@/features/items/ui/forms/verify-dialog";
import { rpcQuery } from "@/lib/orpc/query";
import {
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";
import { cn } from "@/lib/utils";

import { InspectorSection } from "./item-page-layout";
import { StancePill, ValidityIcon } from "./item-record";
import { formatDay, formatShortDay, originName } from "./item-record-fields";

const stanceHelp = {
  unspecified: "No stance yet",
  inspiration: "Look at it, do not copy it",
  preference: "Use it unless there is a reason not to",
  rule: "Always follow it",
  alternative: "Another option to consider",
  avoid: "Kept as a counter-example",
} as const satisfies Record<ItemDetail["stance"], string>;

const caption = "text-caption tracking-normal text-subtle-foreground";

export const StateCard = ({
  label,
  children,
  cardRef,
  className,
}: {
  label: string;
  children: ReactNode;
  cardRef?: RefObject<HTMLElement | null>;
  className?: string;
}) => {
  const labelId = useId();
  return (
    <section
      ref={cardRef}
      aria-labelledby={labelId}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-md border border-border px-3 py-2.5",
        className
      )}
    >
      <h4 id={labelId} className="text-caption text-subtle-foreground">
        {label}
      </h4>
      {children}
    </section>
  );
};

export const cardTrigger =
  "flex min-h-[22px] w-full min-w-0 items-center gap-1.5 rounded-xs text-left text-label focus-visible:focus-ring disabled:opacity-50 [&_svg]:size-3.5 [&_svg]:shrink-0 [&>svg:last-child]:ml-auto";

const ErrorLine = ({ error }: { error: string | undefined }) =>
  error === undefined ? null : (
    <p role="alert" className="text-caption">
      {error}
    </p>
  );

// Paper 07.1: six Stances with their meaning; Rule asks where it applies.
// Only the owner sets Stance (ADR 0003); the other axes stay as they are.
const StanceCard = ({ detail }: { detail: ItemDetail }) => {
  const hydrated = useHydrated();
  const update = useItemUpdate(detail);
  const card = useRef<HTMLElement>(null);
  const scopeId = useId();
  const [draft, setDraft] = useState<{
    stance: ItemDetail["stance"];
    scope: string;
  } | null>(null);
  const open = draft !== null;
  const scope = draft?.scope.trim() ?? "";
  const changed =
    draft !== null &&
    (draft.stance !== detail.stance ||
      (draft.stance === "rule" && scope !== (detail.scope ?? "")));
  const close = () => {
    setDraft(null);
  };
  const save = () => {
    if (draft === null || !changed) {
      close();
      return;
    }
    update.update(
      {
        stance: draft.stance,
        ...(draft.stance === "rule"
          ? { scope: scope === "" ? null : scope }
          : {}),
      },
      { onSuccess: close }
    );
  };
  return (
    <StateCard
      label="Stance"
      cardRef={card}
      className={cn(open && "border-border-strong")}
    >
      <Popover
        open={open}
        onOpenChange={(next) => {
          setDraft(
            next ? { stance: detail.stance, scope: detail.scope ?? "" } : null
          );
        }}
      >
        <PopoverTrigger
          disabled={!hydrated || update.pending}
          className={cardTrigger}
          aria-label={`Stance: ${stanceLabels[detail.stance]}`}
        >
          {detail.stance === "unspecified" ? (
            <span className="text-muted-foreground">Unspecified</span>
          ) : (
            <StancePill stance={detail.stance} />
          )}
          {open ? (
            <ChevronLeft
              aria-hidden="true"
              className="text-subtle-foreground"
            />
          ) : (
            <ChevronDown
              aria-hidden="true"
              className="text-subtle-foreground"
            />
          )}
        </PopoverTrigger>
        <PopoverContent
          anchor={card}
          side="left"
          align="start"
          sideOffset={8}
          className="w-[280px] gap-0 rounded-md p-1.5 text-label shadow-[inset_0_0_0_1px_var(--color-input),0_12px_32px_var(--color-scrim)]"
        >
          <p
            id={`${scopeId}-legend`}
            className="px-2 pt-2 pb-1.5 text-caption tracking-caption text-subtle-foreground"
          >
            How agents should treat this Item
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <RadioGroup
              aria-labelledby={`${scopeId}-legend`}
              value={draft?.stance ?? detail.stance}
              onValueChange={(value) => {
                const stance = stances.find((entry) => entry === value);
                if (stance !== undefined && draft !== null) {
                  setDraft({ ...draft, stance });
                }
              }}
              className="gap-0"
            >
              {stances.map((stance) => {
                const selected = (draft?.stance ?? detail.stance) === stance;
                return (
                  <div
                    key={stance}
                    className={cn(
                      "flex flex-col rounded-sm px-2 py-[7px] hover:bg-highlight",
                      selected && "bg-highlight"
                    )}
                  >
                    {/* oxlint-disable-next-line jsx-a11y/label-has-associated-control -- Base UI renders the radio inside the label. */}
                    <label className="flex cursor-default gap-2.5">
                      <RadioGroupItem value={stance} className="mt-px" />
                      <span className="flex flex-col">
                        <span
                          className={cn(
                            "text-label",
                            selected && "font-semibold"
                          )}
                        >
                          {stanceLabels[stance]}
                        </span>
                        <span
                          className={cn(
                            "text-caption",
                            selected
                              ? "text-muted-foreground"
                              : "text-subtle-foreground"
                          )}
                        >
                          {stanceHelp[stance]}
                        </span>
                      </span>
                    </label>
                    {stance === "rule" && selected && draft !== null && (
                      <div className="flex flex-col gap-1.5 pt-2.5 pl-[26px]">
                        <label
                          htmlFor={scopeId}
                          className="text-caption font-medium"
                        >
                          Rule scope
                        </label>
                        <Input
                          id={scopeId}
                          value={draft.scope}
                          placeholder="For example: Marketing site pages"
                          aria-describedby={`${scopeId}-help`}
                          className="px-2.5 placeholder:text-subtle-foreground"
                          onChange={(event) => {
                            setDraft({ ...draft, scope: event.target.value });
                          }}
                        />
                        <p
                          id={`${scopeId}-help`}
                          className="pt-0.5 text-[11px]/[15px] text-muted-foreground"
                        >
                          {scope === ""
                            ? "Agents will follow this Item as a rule everywhere."
                            : `Agents will follow this Item as a rule on ${scope}.`}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </RadioGroup>
            <div className="mt-1.5 flex items-center justify-end gap-1.5 border-t border-divider px-0.5 pt-2 pb-0.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="font-semibold"
                onClick={close}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={!changed || update.pending}
              >
                Save stance
              </Button>
            </div>
            <ErrorLine error={update.error} />
          </form>
        </PopoverContent>
      </Popover>
      <span className={caption}>
        {/* Agents never set Stance (ADR 0003). */}
        {detail.stance === "unspecified" ? "Only you can set it" : "Set by you"}
      </span>
    </StateCard>
  );
};

// What marking an agent's untouched Item Reviewed means (Paper 07.2).
const ReviewConsequences = ({ agent }: { agent: string }) => (
  <>
    <p className="px-2 pt-2 pb-1.5 text-caption tracking-caption text-subtle-foreground">
      When you mark it Reviewed
    </p>
    {[
      {
        icon: Lock,
        title: `${agent} can no longer edit it`,
        text: "Agents can still read and copy it.",
      },
      {
        icon: RotateCcw,
        title: "Raw again won't reopen editing",
        text: "Your first change closes it for good.",
      },
    ].map(({ icon: Icon, title, text }) => (
      <span key={title} className="flex gap-2.5 px-2 py-[7px]">
        <span className="flex h-[18px] w-4 shrink-0 items-center justify-center">
          <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-label font-normal">{title}</span>
          <span className="text-caption font-normal text-subtle-foreground">
            {text}
          </span>
        </span>
      </span>
    ))}
  </>
);

const maturityCaption = (detail: ItemDetail, agent: string | null) => {
  if (detail.maturity === "reviewed") {
    return [
      "By you",
      detail.reviewedAt !== null && formatShortDay(detail.reviewedAt),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return agent === null
    ? "Not reviewed yet"
    : `${agent} · ${formatShortDay(detail.createdAt)}`;
};

const MaturityCard = ({ detail }: { detail: ItemDetail }) => {
  const hydrated = useHydrated();
  const update = useItemUpdate(detail);
  const card = useRef<HTMLElement>(null);
  const agent = detail.origin === "user" ? null : originName(detail.origin);
  // Reviewing an agent's untouched Item closes agent editing (ADR 0003).
  const warns =
    agent !== null &&
    detail.maturity === "raw" &&
    detail.agentEditLocked !== true;
  const reviewed = (
    <SegmentedControlItem value="reviewed" className="h-auto flex-1 px-0">
      Reviewed
    </SegmentedControlItem>
  );
  return (
    <StateCard label="Maturity" cardRef={card}>
      <SegmentedControl
        aria-label="Maturity"
        value={detail.maturity}
        disabled={!hydrated || update.pending}
        className="flex h-7 w-full items-stretch rounded-sm p-0.5"
        indicatorClassName="rounded-xs border-0"
        onValueChange={(value) => {
          if (
            (value === "raw" || value === "reviewed") &&
            value !== detail.maturity
          ) {
            update.update({ maturity: value });
          }
        }}
      >
        <SegmentedControlItem
          value="raw"
          className="h-auto flex-1 px-0 font-normal text-subtle-foreground"
        >
          Raw
        </SegmentedControlItem>
        {warns ? (
          <Tooltip>
            <TooltipTrigger render={reviewed} />
            <TooltipContent
              anchor={card}
              side="bottom"
              align="end"
              sideOffset={8}
              className="flex w-[280px] max-w-none flex-col items-stretch gap-0 rounded-md p-1.5 shadow-[inset_0_0_0_1px_var(--color-input),0_12px_32px_var(--color-scrim)]"
            >
              <ReviewConsequences agent={agent} />
            </TooltipContent>
          </Tooltip>
        ) : (
          reviewed
        )}
      </SegmentedControl>
      <span className={cn(caption, "font-mono")}>
        {/* Only the owner changes Maturity (ADR 0003). */}
        {maturityCaption(detail, agent)}
      </span>
      <ErrorLine error={update.error} />
    </StateCard>
  );
};

// When the last basis left the Item: the latest retirement.
const retiredOn = (detail: ItemDetail) =>
  detail.verification === null
    ? detail.verificationHistory[0]?.retiredAt
    : undefined;

const validityCaption = (detail: ItemDetail) => {
  const { verification } = detail;
  if (detail.validity === "verified" && verification !== null) {
    return [verification.version, formatShortDay(verification.date)]
      .filter(Boolean)
      .join(" · ");
  }
  if (detail.validity === "needs-reverification") {
    const retired = retiredOn(detail);
    return retired === undefined
      ? "Not checked again yet"
      : `Changed · ${formatShortDay(retired)}`;
  }
  if (detail.validity === "deprecated") {
    return "By you";
  }
  return "No verification recorded";
};

const ValidityCard = ({
  detail,
  refreshing,
  onVerify,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  onVerify: () => void;
}) => {
  const hydrated = useHydrated();
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  const mutation = useMutation(
    rpcQuery.items.setValidity.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: refreshOutdated,
    })
  );
  return (
    <StateCard label="Validity">
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={!hydrated || refreshing || mutation.isPending}
          className={cardTrigger}
          aria-label={`Validity: ${validityLabels[detail.validity]}`}
        >
          {detail.validity !== "unspecified" && (
            <ValidityIcon validity={detail.validity} />
          )}
          <span
            className={cn(
              detail.validity === "unspecified" && "text-muted-foreground",
              detail.validity === "deprecated" &&
                "text-muted-foreground line-through"
            )}
          >
            {validityLabels[detail.validity]}
          </span>
          <ChevronDown aria-hidden="true" className="text-subtle-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuRadioGroup
            value={detail.validity}
            onValueChange={(value) => {
              const validity = validities.find((entry) => entry === value);
              if (validity === undefined || validity === detail.validity) {
                return;
              }
              // Verified needs a recorded basis: open Verify for it.
              if (validity === "verified") {
                onVerify();
                return;
              }
              mutation.mutate({
                id: detail.id,
                revision: detail.revision,
                validity,
              });
            }}
          >
            {validities.map((validity) => (
              <DropdownMenuRadioItem
                closeOnClick
                key={validity}
                value={validity}
              >
                <ValidityIcon validity={validity} />
                {validity === "verified" && detail.validity !== "verified"
                  ? `${verificationAction(detail)}…`
                  : validityLabels[validity]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <span
        className={cn(
          caption,
          detail.validity !== "unspecified" && "font-mono"
        )}
      >
        {validityCaption(detail)}
      </span>
      <ErrorLine
        error={
          mutation.isError
            ? lifecycleErrorMessage(
                mutation.error,
                "Unable to update Validity. Try again."
              )
            : undefined
        }
      />
    </StateCard>
  );
};

const EvidenceRow = ({
  label,
  long = false,
  mono = false,
  children,
}: {
  label: string;
  long?: boolean;
  mono?: boolean;
  children: ReactNode;
}) => (
  <div className="flex min-h-9 items-start pt-[9px]">
    <dt className="w-24 shrink-0 text-label text-subtle-foreground">{label}</dt>
    <dd
      className={cn(
        "min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap text-muted-foreground",
        long ? "text-body-sm/[19px]" : "text-label",
        mono && "font-mono"
      )}
    >
      {children}
    </dd>
  </div>
);

export const Evidence = ({
  evidence,
}: {
  evidence: NonNullable<ItemDetail["verification"]>;
}) => (
  <dl className="flex flex-col">
    {evidence.version !== "" && (
      <EvidenceRow label="Version" mono>
        {evidence.version}
      </EvidenceRow>
    )}
    <EvidenceRow label="Scope" long>
      {evidence.scope}
    </EvidenceRow>
    {evidence.conditions !== "" && (
      <EvidenceRow label="Conditions" long>
        {evidence.conditions}
      </EvidenceRow>
    )}
    <EvidenceRow label="Checked" mono>
      {formatDay(evidence.date)} · by{" "}
      {evidence.origin === "user" ? "you" : originName(evidence.origin)}
    </EvidenceRow>
    {evidence.notes !== "" && (
      <EvidenceRow label="Note" long>
        {evidence.notes}
      </EvidenceRow>
    )}
  </dl>
);

// Paper 07.3 "Verified against": the current basis, else the last one kept
// in history, else what Verify will record.
const VerifiedAgainst = ({
  detail,
  onVerify,
  disabled,
}: {
  detail: ItemDetail;
  onVerify: () => void;
  disabled: boolean;
}) => {
  const last = lastVerification(detail);
  const retired = retiredOn(detail);
  const action = verificationAction(detail);
  return (
    <InspectorSection
      label={
        last === null || detail.verification !== null
          ? "Verified against"
          : "Last verified against"
      }
      aside={
        <Button
          variant="outline"
          size="sm"
          className="-my-1 font-normal"
          disabled={disabled}
          onClick={onVerify}
        >
          {action === "Verify" ? (
            <Shield aria-hidden="true" className="text-muted-foreground" />
          ) : (
            <RotateCw aria-hidden="true" className="text-muted-foreground" />
          )}
          {action}
        </Button>
      }
    >
      {last === null ? (
        <p className="text-body-sm/[19px] text-muted-foreground">
          {detail.validity === "needs-reverification"
            ? "No previous verification is recorded. Reverify to check the current version."
            : "Not verified yet. Marking it Reviewed doesn't verify it; Verify records what you checked and on which version."}
        </p>
      ) : (
        <>
          {retired !== undefined && (
            <p className="text-body-sm/[19px]">
              {detail.validity === "deprecated"
                ? "Kept as history. You deprecated this Item."
                : `Moved to history on ${formatShortDay(retired)}.`}
            </p>
          )}
          <Evidence evidence={last} />
          <p className="pt-0.5 text-[11px]/[15px] text-subtle-foreground">
            Meaning-preserving wording edits keep verification. Technical
            changes require reverification.
          </p>
        </>
      )}
    </InspectorSection>
  );
};

// Each opening gets a fresh form for the Item's current Revision.
const useVerify = (detail: ItemDetail, refreshing: boolean) => {
  const [verifying, setVerifying] = useState(false);
  const [opening, setOpening] = useState(0);
  return {
    handleOpen: () => {
      setOpening((count) => count + 1);
      setVerifying(true);
    },
    dialog: (
      <VerifyDialog
        key={opening}
        detail={detail}
        open={verifying}
        onOpenChange={setVerifying}
        refreshing={refreshing}
      />
    ),
  };
};

// The Organize tab's Stance & state grid and its verification basis.
export const ItemAssessment = ({
  detail,
  refreshing,
  lifecycle,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  lifecycle: ReactNode;
}) => {
  const hydrated = useHydrated();
  const verify = useVerify(detail, refreshing);
  return (
    <>
      <InspectorSection label="Stance & state" className="gap-2">
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <StanceCard detail={detail} />
          <MaturityCard detail={detail} />
          <ValidityCard
            detail={detail}
            refreshing={refreshing}
            onVerify={verify.handleOpen}
          />
          {lifecycle}
        </div>
      </InspectorSection>
      <VerifiedAgainst
        detail={detail}
        disabled={!hydrated || refreshing}
        onVerify={verify.handleOpen}
      />
      {verify.dialog}
    </>
  );
};

const Notice = ({
  icon,
  title,
  aside,
  action,
  children,
  raised = false,
  label,
}: {
  icon: ReactNode;
  title: string;
  aside?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  raised?: boolean;
  label: string;
}) => (
  <section
    aria-label={label}
    className={cn(
      "flex flex-col gap-1.5 rounded-md border border-border p-4",
      raised && "bg-card"
    )}
  >
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-3 text-body-sm/[19px] font-medium [&_svg]:size-4 [&_svg]:shrink-0">
        {icon}
        {title}
      </h2>
      {aside !== undefined && (
        <span className="shrink-0 font-mono text-caption text-subtle-foreground">
          {aside}
        </span>
      )}
      {action}
    </div>
    <div className="flex flex-col gap-0.5 pl-7">{children}</div>
  </section>
);

// The Item that supersedes this one, when the owner recorded it.
const supersededBy = (detail: ItemDetail) =>
  detail.relationships.find(
    (relationship) =>
      relationship.type === "supersedes" &&
      relationship.targetItemId === detail.id
  )?.otherItem;

// Reading-column notices (Paper 07.3): why the Item needs a new check, the
// owner's deprecation, and an agent's observation (never a verification).
export const AssessmentNotices = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const verify = useVerify(detail, refreshing);
  const last = lastVerification(detail);
  const retired = retiredOn(detail);
  const successor = supersededBy(detail);
  const notices = [
    detail.validity === "needs-reverification" && (
      <Notice
        key="changed"
        label="Needs reverification"
        raised
        icon={<RotateCw aria-hidden="true" className="text-warning" />}
        title="Needs reverification"
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="-my-1"
            disabled={!hydrated || refreshing}
            onClick={verify.handleOpen}
          >
            {verificationAction(detail)}
          </Button>
        }
      >
        <p className="text-body-sm/[19px] text-muted-foreground">
          {last === null || retired === undefined
            ? "No check covers the current version yet."
            : `The ${formatShortDay(last.date)} check moved to history on ${formatShortDay(retired)}. The current version needs a new check.`}
        </p>
      </Notice>
    ),
    detail.validity === "deprecated" && (
      <Notice
        key="deprecated"
        label="Deprecated"
        icon={<Minus aria-hidden="true" className="text-subtle-foreground" />}
        title="Deprecated by you"
      >
        {successor !== undefined && (
          <p className="text-body-sm/[19px]">
            Use{" "}
            <Link
              to="/items/$itemId"
              params={{ itemId: successor.id }}
              className="rounded-xs text-link hover:underline focus-visible:focus-ring"
            >
              {successor.title}
            </Link>{" "}
            instead.
          </p>
        )}
        <p className="text-caption text-subtle-foreground">
          Left out of default search for you and agents. Search still finds it
          when you include Deprecated.
        </p>
      </Notice>
    ),
    detail.agentObservation !== null && (
      <Notice
        key="observation"
        label="Agent observation"
        icon={<Bot aria-hidden="true" className="text-muted-foreground" />}
        title="Agent observation"
        aside={
          detail.agentObservationOrigin === null
            ? undefined
            : `${originName(detail.agentObservationOrigin)}${
                detail.createdByConnectionId === null ? "" : " via MCP"
              }`
        }
      >
        <p className="text-body-sm/[19px] wrap-break-word whitespace-pre-wrap">
          {detail.agentObservation}
        </p>
        <p className="text-caption text-subtle-foreground">
          Not your verification. Validity stays as it is.
        </p>
      </Notice>
    ),
  ].filter(Boolean);
  return (
    <>
      {notices.length > 0 && (
        <div className="flex w-full max-w-[760px] flex-col gap-3">
          {notices}
        </div>
      )}
      {verify.dialog}
    </>
  );
};
