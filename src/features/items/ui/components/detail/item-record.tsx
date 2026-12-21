import { Link } from "@tanstack/react-router";
import {
  Bot,
  Link2,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Archive,
  CircleCheckBig,
  Minus,
  RotateCw,
  ShieldCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { useCollectionItemSequence } from "@/features/collections/public";
import {
  formatOrigin,
  stanceLabels,
  validityLabels,
} from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { relationshipLabel } from "@/features/items/ui/components/detail/relationship-label";
import { AddRelationshipDialog } from "@/features/items/ui/forms/add-relationship-dialog";
import { cn } from "@/lib/utils";

import { itemCollection } from "./item-page-header";
import type { ItemOrigin } from "./item-page-header";
import { ItemPath, SpaceSwatch } from "./item-path";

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
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export const formatDay = (value: string) => dayFormat.format(new Date(value));
export const formatShortDay = (value: string) =>
  shortDayFormat.format(new Date(value));

// "2 days ago", "3 hours ago", "just now".
export const formatAgo = (value: string, now = Date.now()) => {
  const seconds = Math.round((new Date(value).getTime() - now) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) {
      return relative.format(Math.round(seconds / size), unit);
    }
  }
  return "just now";
};

// Tags the owner added to an Agent's Item.
export const ownerTags = (detail: ItemDetail) =>
  detail.tags.filter(
    (tag) => detail.agentContributions?.tags.includes(tag) !== true
  );

export const originName = (origin: ItemDetail["origin"]) =>
  origin === "user" ? "You" : origin.slice(origin.indexOf(":") + 1);

const StatusIcon = ({ children }: { children: ReactNode }) => (
  <span className="flex shrink-0 items-center gap-[5px] text-label [&_svg]:size-3.5 [&_svg]:shrink-0">
    {children}
  </span>
);

// Reviewed: a ring with a filled centre; Active: a rounded square (Paper 05
// meta strip).
const ReviewedIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="text-muted-foreground">
    <circle
      cx="12"
      cy="12"
      r="8.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <circle cx="12" cy="12" r="3.5" fill="currentColor" />
  </svg>
);

export const ActiveIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="text-muted-foreground">
    <rect
      x="4"
      y="4"
      width="16"
      height="16"
      rx="4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
    />
  </svg>
);

const RawIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="text-muted-foreground">
    <circle
      cx="12"
      cy="12"
      r="8.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
    />
  </svg>
);

// The faint middle dot between the strip's leading facts.
const MetaDot = () => (
  <li aria-hidden="true" className="shrink-0 px-0.5 text-border-badge">
    ·
  </li>
);

export const ValidityIcon = ({
  validity,
}: {
  validity: ItemDetail["validity"];
}) => {
  if (validity === "verified") {
    return <ShieldCheck aria-hidden="true" className="text-success" />;
  }
  if (validity === "needs-reverification") {
    return <RotateCw aria-hidden="true" className="text-warning" />;
  }
  return <Minus aria-hidden="true" className="text-subtle-foreground" />;
};

export const StancePill = ({ stance }: { stance: ItemDetail["stance"] }) => (
  <span
    className={cn(
      "inline-flex h-[22px] items-center rounded-full border border-border-badge px-2 text-caption font-medium",
      stance === "unspecified" && "text-subtle-foreground",
      stance === "rule" && "border-foreground font-bold"
    )}
  >
    {stanceLabels[stance]}
  </span>
);

const TemplateMeta = ({ variableCount }: { variableCount: number }) =>
  variableCount > 0 && (
    <>
      <li>Template</li>
      <MetaDot />
      <li>
        {variableCount} {variableCount === 1 ? "variable" : "variables"}
      </li>
      <MetaDot />
    </>
  );

const ItemStance = ({
  stance,
  isTemplate,
}: Pick<ItemDetail, "stance"> & { isTemplate: boolean }) =>
  (stance !== "unspecified" || !isTemplate) && (
    <>
      <MetaDot />
      <li className="flex shrink-0 items-center">
        {stance === "unspecified" ? (
          "Stance unspecified"
        ) : (
          <>
            <span className="sr-only">Stance: </span>
            <StancePill stance={stance} />
          </>
        )}
      </li>
    </>
  );

const ItemValidity = ({
  validity,
  isTemplate,
}: Pick<ItemDetail, "validity"> & { isTemplate: boolean }) => {
  if (validity === "unspecified") {
    return isTemplate ? null : (
      <span className="shrink-0 text-muted-foreground">
        Validity unspecified
      </span>
    );
  }
  return (
    <StatusIcon>
      <ValidityIcon validity={validity} />
      <span
        className={cn(
          validity === "deprecated" && "text-muted-foreground line-through"
        )}
      >
        {validityLabels[validity]}
      </span>
    </StatusIcon>
  );
};

// Title, description and the meta strip (Paper 05.1 record header).
export const RecordHeader = ({
  detail,
  origin,
  byline,
}: {
  detail: ItemDetail;
  origin?: ItemOrigin;
  // Agent-added Items name their connection under the title (Paper 14.5).
  byline?: ReactNode;
}) => {
  const collection = itemCollection(detail, origin);
  const more = detail.memberships.length - 1;
  const [template] = detail.templates ?? [];
  const variableCount =
    template?.blockIndex === null ? template.variables.length : 0;
  return (
    <header
      className="flex w-full max-w-[848px] flex-col gap-4 data-[template]:gap-5"
      data-template={variableCount > 0 ? "" : undefined}
    >
      <h1
        tabIndex={-1}
        className="max-w-[720px] text-display font-bold tracking-display wrap-anywhere outline-none"
      >
        {detail.title}
      </h1>
      {byline}
      {detail.description !== null && detail.description !== "" && (
        <p className="max-w-[720px] text-title/[26px] wrap-break-word whitespace-pre-wrap text-muted-foreground">
          {detail.description}
        </p>
      )}
      <ul
        aria-label="Item status"
        className="flex w-full flex-wrap items-center gap-x-2 gap-y-1.5 pt-1 text-label text-muted-foreground"
      >
        {detail.itemType !== null && (
          <>
            <li className="shrink-0">{detail.itemType}</li>
            <MetaDot />
          </>
        )}
        <TemplateMeta variableCount={variableCount} />
        <li className="flex min-w-0 items-center gap-1.5">
          {collection?.path === undefined ? (
            <span className="font-mono">
              {detail.lifecycle === "archived" ? "Archive" : "Inbox"}
            </span>
          ) : (
            <>
              <SpaceSwatch path={collection.path} />
              <ItemPath path={collection.path} className="truncate" />
              {more > 0 && (
                <span className="shrink-0 font-mono text-subtle-foreground">
                  +{more}
                </span>
              )}
            </>
          )}
        </li>
        <ItemStance stance={detail.stance} isTemplate={variableCount > 0} />
        {variableCount > 0 && detail.stance === "unspecified" && <MetaDot />}
        <li className="flex shrink-0 items-center gap-2 text-foreground">
          {byline === undefined && (
            <StatusIcon>
              {detail.maturity === "reviewed" ? <ReviewedIcon /> : <RawIcon />}
              {detail.maturity === "reviewed" ? "Reviewed" : "Raw"}
            </StatusIcon>
          )}
          <ItemValidity
            validity={detail.validity}
            isTemplate={variableCount > 0}
          />
          <StatusIcon>
            {detail.lifecycle === "archived" ? (
              <Archive aria-hidden="true" className="text-muted-foreground" />
            ) : (
              <ActiveIcon />
            )}
            {detail.lifecycle === "archived" ? "Archived" : "Active"}
          </StatusIcon>
        </li>
      </ul>
    </header>
  );
};

// Related Items table: relation, title and type, location (Paper 05.1).
export const RelatedItems = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => (
  <section
    aria-label="Related Items"
    className="flex w-full max-w-[760px] flex-col"
  >
    <div className="flex items-center justify-between pb-3">
      <h2 className="text-title font-semibold">Related Items</h2>
      {detail.lifecycle !== "trashed" && (
        <AddRelationshipDialog
          detail={detail}
          refreshing={refreshing}
          trigger={{
            label: "Link Item",
            variant: "ghost",
            className: "w-auto text-muted-foreground",
            icon: <Link2 aria-hidden="true" />,
          }}
        />
      )}
    </div>
    {detail.relationships.length === 0 ? (
      <p className="border-t border-divider py-4 text-label text-muted-foreground">
        No Related Items yet.
      </p>
    ) : (
      <ul className="border-t border-divider">
        {detail.relationships.map((relationship) => {
          const { otherItem } = relationship;
          return (
            <li
              key={`${relationship.sourceItemId}:${relationship.targetItemId}:${relationship.type}`}
            >
              <Link
                to="/items/$itemId"
                params={{ itemId: otherItem.id }}
                className="group flex min-h-13 items-center gap-4 border-b border-divider py-2 focus-visible:focus-ring"
              >
                <span className="w-28 shrink-0 text-label text-muted-foreground">
                  {relationshipLabel(detail.id, relationship)}
                </span>
                <span className="flex min-w-0 flex-1 items-baseline gap-2">
                  <span className="truncate text-body font-medium group-hover:underline">
                    {otherItem.title}
                  </span>
                  {otherItem.itemType !== null && (
                    <span className="shrink-0 text-label text-subtle-foreground">
                      {otherItem.itemType}
                    </span>
                  )}
                </span>
                {relationship.origin !== "user" && (
                  <span className="sr-only md:hidden">
                    Added by {formatOrigin(relationship.origin)}
                  </span>
                )}
                <span className="hidden w-[260px] shrink-0 items-center gap-2 text-label md:flex">
                  {/* An agent's link names its connection (Paper 14.5). */}
                  {relationship.origin !== "user" && (
                    <span className="truncate text-muted-foreground">
                      Added by {originName(relationship.origin)}
                    </span>
                  )}
                  {relationship.origin === "user" &&
                    otherItem.location === undefined && (
                      <span className="text-subtle-foreground">Inbox</span>
                    )}
                  {relationship.origin !== "user" ||
                  otherItem.location === undefined ? null : (
                    <>
                      <SpaceSwatch path={otherItem.location} />
                      <span className="truncate text-muted-foreground">
                        {otherItem.location}
                      </span>
                    </>
                  )}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-subtle-foreground"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    )}
  </section>
);

interface HistoryEvent {
  key: string;
  icon: LucideIcon;
  label: string;
  text: string;
  note?: string;
  // ISO date or time, when the event has a stored date.
  when?: string;
}

const checkedText = (evidence: NonNullable<ItemDetail["verification"]>) =>
  `${[evidence.version, evidence.scope].filter(Boolean).join(" on ")}, by ${
    evidence.origin === "user" ? "you" : originName(evidence.origin)
  }`;

const sentence = (text: string) =>
  text === "" || /[.!?]$/u.test(text) ? text : `${text}.`;

const listFormat = new Intl.ListFormat("en", { type: "conjunction" });

// An Agent's latest revision and the owner's change that closed agent edits
// (Paper 14.5). A review has its own event.
const agentEvents = (detail: ItemDetail): HistoryEvent[] => {
  if (detail.origin === "user") {
    return [];
  }
  const agent = originName(detail.origin);
  const added = ownerTags(detail);
  const events: HistoryEvent[] = [];
  if (detail.agentRevision !== null && detail.agentRevision !== undefined) {
    const { files, at } = detail.agentRevision;
    events.push({
      key: "agent-revised",
      icon: Pencil,
      label: "Updated",
      text:
        files.length === 0
          ? `${agent} revised this Item`
          : `${agent} added ${listFormat.format(files)}`,
      when: at,
    });
  }
  if (detail.agentEditLocked === true && detail.maturity !== "reviewed") {
    events.push({
      key: "owner-edited",
      icon: Pencil,
      label: "Updated",
      text:
        added.length === 0
          ? "You edited this Item"
          : `You added ${added.length === 1 ? "Tag" : "Tags"} ${listFormat.format(added)}`,
      when: detail.updatedAt,
    });
  }
  return events;
};

// Paper 14 reads Agent contributions in chronological order. The assessment
// timeline in Paper 07 presents owner Items newest first.
const historyEvents = (detail: ItemDetail): HistoryEvent[] => {
  const agent = detail.origin === "user" ? null : originName(detail.origin);
  const via = detail.createdByConnectionId === null ? "" : " via MCP";
  const successor = detail.relationships.find(
    (relationship) =>
      relationship.type === "supersedes" &&
      relationship.targetItemId === detail.id
  )?.otherItem;
  const events: (HistoryEvent | false)[] = [
    detail.validity === "deprecated" && {
      key: "deprecated",
      icon: Minus,
      label: "Deprecated",
      text: "Marked as deprecated by you",
      note:
        successor === undefined
          ? undefined
          : `Superseded by ${successor.title}.`,
    },
    detail.verification !== null && {
      key: "verified",
      icon: ShieldCheck,
      label: "Verified",
      text: checkedText(detail.verification),
      note: sentence(detail.verification.conditions) || undefined,
      when: detail.verification.date,
    },
    ...detail.verificationHistory.map((evidence) => ({
      key: `verified-${evidence.revision}`,
      icon: ShieldCheck,
      label: "Verified",
      text: checkedText(evidence),
      note: [
        sentence(evidence.conditions),
        `Moved to history on ${formatShortDay(evidence.retiredAt)}.`,
      ]
        .filter(Boolean)
        .join(" "),
      when: evidence.date,
    })),
    detail.maturity === "reviewed" && {
      key: "reviewed",
      icon: CircleCheckBig,
      label: "Reviewed",
      text: "Marked as reviewed by you",
      note:
        agent === null
          ? undefined
          : `${agent} can no longer edit it. Marking it Raw again won't reopen editing.`,
      when: detail.reviewedAt ?? undefined,
    },
    ...agentEvents(detail),
    {
      key: "created",
      icon: agent === null ? Pencil : Bot,
      label: "Created",
      text: agent === null ? "Saved by you" : `Saved by ${agent}${via}`,
      when: detail.createdAt,
    },
  ];
  const chronological = agent !== null;
  return (
    events
      .filter((event) => event !== false)
      // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
      .sort((a, b) => {
        const first = a.when === undefined ? Infinity : Date.parse(a.when);
        const second = b.when === undefined ? Infinity : Date.parse(b.when);
        return chronological ? first - second : second - first;
      })
  );
};

// "How this Item got here": the Item's assessment timeline (Paper 07).
export const Colophon = ({
  detail,
  onHistory,
}: {
  detail: ItemDetail;
  onHistory: () => void;
}) => {
  const events = historyEvents(detail);
  return (
    <section
      aria-label="How this Item got here"
      className="flex w-full max-w-[760px] flex-col gap-5 border-t border-divider pt-7"
    >
      <div className="flex items-baseline justify-between">
        <h2 className="text-title/[22px] font-semibold tracking-title">
          How this Item got here
        </h2>
        {(detail.verification !== null ||
          detail.verificationHistory.length > 0) && (
          <button
            type="button"
            className="rounded-xs text-label text-link hover:underline focus-visible:focus-ring"
            onClick={onHistory}
          >
            Verification history
          </button>
        )}
      </div>
      <ol className="flex flex-col">
        {events.map(({ key, icon: Icon, label, text, note, when }, index) => {
          const last = index === events.length - 1;
          return (
            <li key={key} className="flex gap-3.5">
              <span className="flex w-7 shrink-0 flex-col items-center">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-background text-muted-foreground">
                  <Icon aria-hidden="true" className="size-3.5" />
                </span>
                {!last && (
                  <span
                    aria-hidden="true"
                    className="min-h-4 w-px grow bg-border"
                  />
                )}
              </span>
              <span
                className={cn(
                  "flex min-w-0 grow justify-between gap-4 pt-[5px]",
                  !last && "pb-[22px]"
                )}
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-label font-medium wrap-anywhere">
                    <span className="font-normal text-subtle-foreground">
                      {label} ·{" "}
                    </span>
                    {text}
                  </span>
                  {note !== undefined && (
                    <span className="text-body-sm/[19px] wrap-anywhere text-subtle-foreground">
                      {note}
                    </span>
                  )}
                </span>
                {when !== undefined && (
                  <time
                    dateTime={when}
                    className="shrink-0 font-mono text-caption/[18px] text-subtle-foreground"
                  >
                    {formatDay(when)}
                  </time>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

// "‹ Feature comparison table · 4 of 9 in Pricing · Annual price note ›".
export const CollectionNeighbours = ({
  detail,
  origin,
}: {
  detail: ItemDetail;
  origin?: ItemOrigin;
}) => {
  const collection = itemCollection(detail, origin);
  const sequence = useCollectionItemSequence(
    collection?.collectionId,
    collection?.page ?? 0,
    detail.id
  );
  if (
    collection === undefined ||
    sequence.position === undefined ||
    sequence.total === undefined
  ) {
    return null;
  }
  const link = (direction: "previous" | "next") => {
    const target = sequence[direction];
    if (target === undefined) {
      return <span className="flex-1" />;
    }
    const label = direction === "previous" ? "Previous Item" : "Next Item";
    return (
      <Link
        to="/items/$itemId"
        params={{ itemId: target.itemId }}
        search={(previous) => ({
          ...previous,
          from: collection.collectionId,
          fromPage: target.page === 0 ? undefined : target.page,
        })}
        aria-label={`${label}: ${target.title}`}
        className={cn(
          buttonVariants({ variant: "ghost" }),
          "min-w-0 flex-1 basis-0 px-1",
          direction === "next" ? "justify-end" : "justify-start"
        )}
      >
        {direction === "previous" && <ChevronLeft aria-hidden="true" />}
        <span className="truncate">
          {detail.origin === "user" ? target.title : label}
        </span>
        {direction === "next" && <ChevronRight aria-hidden="true" />}
      </Link>
    );
  };
  return (
    <nav
      aria-label="Neighbouring Items"
      className="flex h-11 w-full max-w-[760px] items-center gap-4 border-t border-divider"
    >
      {link("previous")}
      <span className="shrink-0 text-caption text-subtle-foreground tabular-nums">
        {sequence.position} of {sequence.total}
        {collection.path !== undefined &&
          ` in ${collection.path.split(" / ").at(-1)}`}
      </span>
      {link("next")}
    </nav>
  );
};
