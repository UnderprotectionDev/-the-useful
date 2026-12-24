import { useHydrated } from "@tanstack/react-router";

import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { AgentMark } from "@/features/agent-access/public";
import { useItemUpdate } from "@/features/items/hooks/use-item-update";
import type { ItemDetail } from "@/features/items/schemas";

import { formatShortDay, ownerTags, originName } from "./item-record-fields";

const listing = (parts: string[]) =>
  parts.length < 2
    ? (parts[0] ?? "")
    : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) ?? ""}`;

// Mirrors the server's rule for agent revisions (revise_item).
const isAgentEditable = (detail: ItemDetail) =>
  detail.createdByConnectionId !== null &&
  detail.origin !== "user" &&
  detail.agentEditLocked !== true &&
  detail.lifecycle === "active" &&
  detail.maturity === "raw";

// A quiet line beside the owner's own edits, until the first one is saved.
export const FirstChangeNote = ({
  detail,
}: {
  detail: ItemDetail | undefined;
}) =>
  detail !== undefined &&
  isAgentEditable(detail) && (
    <p className="text-body-sm text-muted-foreground">
      Your first change ends agent edits on this Item.
    </p>
  );

// What the owner's review means for agent edits, or what closed them.
const consequence = (detail: ItemDetail) => {
  if (detail.agentEditLocked !== true) {
    return detail.createdByConnectionId === null
      ? undefined
      : "Your first change, including marking this Item as Reviewed, permanently ends agent edits.";
  }
  if (detail.maturity === "reviewed" && detail.reviewedAt !== null) {
    return `You marked this Item as Reviewed on ${formatShortDay(detail.reviewedAt)}.`;
  }
  const added = ownerTags(detail);
  if (added.length > 0) {
    // The owner made the latest change once agent edits closed.
    return `You added the ${listing(added)} ${added.length === 1 ? "Tag" : "Tags"} on ${formatShortDay(detail.updatedAt)}.`;
  }
  return "Your first change permanently ended agent edits.";
};

// Paper 14.5: who added the Item, its Maturity switch, and what reviewing
// means for agent edits. Only the owner changes Maturity (ADR 0003).
export const AgentByline = ({ detail }: { detail: ItemDetail }) => {
  const hydrated = useHydrated();
  const update = useItemUpdate(detail);
  const agent = originName(detail.origin);
  const note = consequence(detail);
  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex shrink-0 items-center gap-2">
          <AgentMark name={agent} className="size-[18px]" />
          <span className="text-body font-semibold">Added by {agent}</span>
        </span>
        <SegmentedControl
          aria-label="Maturity"
          value={detail.maturity}
          disabled={
            !hydrated || update.pending || detail.lifecycle === "trashed"
          }
          className="flex h-7 w-44 items-stretch rounded-sm p-0.5"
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
            className="h-auto flex-1 px-0 font-normal"
          >
            Raw
          </SegmentedControlItem>
          <SegmentedControlItem
            value="reviewed"
            className="h-auto flex-1 px-0 font-normal"
          >
            Reviewed
          </SegmentedControlItem>
        </SegmentedControl>
      </div>
      {note !== undefined && (
        <p className="text-body-sm text-muted-foreground">{note}</p>
      )}
      {update.error !== undefined && (
        <p role="alert" className="text-body-sm">
          {update.error}
        </p>
      )}
    </div>
  );
};
