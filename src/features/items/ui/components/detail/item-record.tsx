import { Link } from "@tanstack/react-router";
import {
  BadgeCheck,
  Bot,
  Link2,
  Pencil,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDot,
  Minus,
  RotateCw,
  ShieldCheck,
} from "lucide-react";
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

const ActiveIcon = () => (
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

// Title, description and the meta strip (Paper 05.1 record header).
export const RecordHeader = ({
  detail,
  origin,
}: {
  detail: ItemDetail;
  origin?: ItemOrigin;
}) => {
  const collection = itemCollection(detail, origin);
  const more = detail.memberships.length - 1;
  return (
    <header className="flex w-full max-w-[848px] flex-col gap-4">
      <h1
        tabIndex={-1}
        className="max-w-[720px] text-display font-bold tracking-display wrap-anywhere outline-none"
      >
        {detail.title}
      </h1>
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
        <MetaDot />
        <li className="flex shrink-0 items-center">
          <span className="sr-only">Stance: </span>
          <StancePill stance={detail.stance} />
        </li>
        <li className="flex shrink-0 items-center gap-2 text-foreground">
          <StatusIcon>
            {detail.maturity === "reviewed" ? (
              <ReviewedIcon />
            ) : (
              <CircleDot
                aria-hidden="true"
                className="text-subtle-foreground"
              />
            )}
            {detail.maturity === "reviewed" ? "Reviewed" : "Raw"}
          </StatusIcon>
          {detail.validity !== "unspecified" && (
            <StatusIcon>
              <ValidityIcon validity={detail.validity} />
              {validityLabels[detail.validity]}
            </StatusIcon>
          )}
          <StatusIcon>
            {detail.lifecycle === "archived" ? (
              <CircleCheck
                aria-hidden="true"
                className="text-muted-foreground"
              />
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
                  <span className="sr-only">
                    Added by {formatOrigin(relationship.origin)}
                  </span>
                )}
                <span className="hidden w-[260px] shrink-0 items-center gap-2 text-label md:flex">
                  {otherItem.location === undefined ? (
                    <span className="text-subtle-foreground">Inbox</span>
                  ) : (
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

// "How this Item got here": created, verified, updated (Paper 05.1 colophon).
export const Colophon = ({
  detail,
  onHistory,
}: {
  detail: ItemDetail;
  onHistory: () => void;
}) => {
  const rows = [
    {
      icon: detail.origin === "user" ? Pencil : Bot,
      label: "Created",
      text:
        detail.origin === "user"
          ? "Saved by you"
          : `Saved by ${originName(detail.origin)}${
              detail.createdByConnectionId === null ? "" : " via MCP"
            }`,
      when: formatDay(detail.createdAt),
    },
    detail.maturity === "reviewed" && {
      icon: BadgeCheck,
      label: "Reviewed",
      text: "Marked as reviewed by you",
      when: detail.reviewedAt === null ? "" : formatDay(detail.reviewedAt),
    },
    detail.verification !== null && {
      icon: ShieldCheck,
      label: "Verified",
      text: `Checked against ${
        detail.verification.version || detail.verification.scope
      }`,
      when: formatDay(detail.verification.date),
    },
    {
      icon: Pencil,
      label: "Updated",
      // Agents only revise their own untouched Items (ADR 0003), so an
      // owner-saved or owner-locked Item was last changed by the owner.
      text:
        detail.origin === "user" || detail.agentEditLocked === true
          ? "Last changed by you"
          : `Last changed by ${originName(detail.origin)}`,
      when: formatAgo(detail.updatedAt),
    },
  ].filter((row) => row !== false);
  return (
    <section
      aria-label="How this Item got here"
      className="flex w-full max-w-[760px] flex-col gap-5 border-t border-divider pt-7"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-title font-semibold">How this Item got here</h2>
        <button
          type="button"
          className="rounded-xs text-label text-link hover:underline focus-visible:focus-ring"
          onClick={onHistory}
        >
          Verification history
        </button>
      </div>
      <ol className="flex flex-col gap-4">
        {rows.map(({ icon: Icon, label, text, when }) => (
          <li key={label} className="flex items-center gap-3 text-label">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-divider text-muted-foreground">
              <Icon aria-hidden="true" className="size-3" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="text-subtle-foreground">{label} · </span>
              <span className="font-medium">{text}</span>
            </span>
            <span className="shrink-0 text-caption text-subtle-foreground">
              {when}
            </span>
          </li>
        ))}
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
    return (
      <Link
        to="/items/$itemId"
        params={{ itemId: target.itemId }}
        search={(previous) => ({
          ...previous,
          from: collection.collectionId,
          fromPage: target.page === 0 ? undefined : target.page,
        })}
        aria-label={`${direction === "previous" ? "Previous" : "Next"} Item: ${target.title}`}
        className={cn(
          buttonVariants({ variant: "ghost" }),
          "min-w-0 flex-1 basis-0 px-1",
          direction === "next" ? "justify-end" : "justify-start"
        )}
      >
        {direction === "previous" && <ChevronLeft aria-hidden="true" />}
        <span className="truncate">{target.title}</span>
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
