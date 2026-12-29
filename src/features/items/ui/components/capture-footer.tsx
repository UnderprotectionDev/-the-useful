import { Link } from "@tanstack/react-router";
import { CircleAlertIcon, RotateCwIcon } from "lucide-react";
import type { Ref } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { collectionPath } from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import { collectionColor } from "@/features/items/ui/components/capture-destination";
import type { FooterError } from "@/features/items/ui/forms/capture-status";
import { cn } from "@/lib/utils";

// Says what stopped the save beside the action that repeats it; where the
// draft goes stays readable on the left (Paper 17.2).
const SaveProblem = ({ title, messages }: FooterError) => (
  <div
    role="alert"
    className="mr-1 flex max-w-md min-w-0 items-start gap-2 max-sm:order-first max-sm:w-full"
  >
    <CircleAlertIcon
      aria-hidden="true"
      className="mt-px size-4 shrink-0 text-destructive"
    />
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="text-label font-medium text-foreground">{title}</p>
      <p className="line-clamp-2 text-caption tracking-normal text-muted-foreground">
        {messages.join(" ")}
      </p>
    </div>
  </div>
);

const Destination = ({
  collections,
  entry,
}: {
  collections: CollectionSummary[];
  entry: CollectionSummary | undefined;
}) =>
  entry ? (
    <span style={{ color: collectionColor(collections, entry) }}>
      {collectionPath(collections, entry)}
    </span>
  ) : (
    <span className="text-foreground">Inbox</span>
  );

const catchFailure = (submit: Promise<unknown>) => {
  void submit.catch(() => {
    /* Query retains the failure. */
  });
};

const SaveTarget = ({
  collections,
  collectionIds,
  counts,
  duplicate,
  narrow,
}: {
  collections: CollectionSummary[];
  collectionIds: string[];
  counts: string;
  duplicate: boolean;
  // Leaves room for the save problem beside it.
  narrow: boolean;
}) => {
  const primary = collections.find(({ id }) => id === collectionIds[0]);
  return (
    <p
      className={cn(
        "flex min-w-0 flex-1 items-center gap-3 text-sm text-muted-foreground",
        narrow && "max-sm:basis-full"
      )}
    >
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-[2px]"
        style={{
          backgroundColor: primary
            ? collectionColor(collections, primary)
            : "var(--subtle-foreground)",
        }}
      />
      <span className="min-w-0 truncate">
        {duplicate ? "Separate Item would go to " : "Saves to "}
        <Destination collections={collections} entry={primary} />
        {collectionIds.length > 1 && ` +${collectionIds.length - 1}`}
        {!duplicate && counts}
      </span>
    </p>
  );
};

// Where the draft lands, then the actions: Save, or the duplicate decision.
export const CaptureFooter = ({
  collections,
  collectionIds,
  counts,
  error,
  failed,
  duplicateMatchId,
  replayed,
  isSubmitting,
  ready,
  submitLabel,
  submitClassName,
  saveRef,
  existingRef,
  onClose,
  onKeepDraft,
  onCreateSeparate,
}: {
  collections: CollectionSummary[];
  collectionIds: string[];
  counts: string;
  error?: FooterError;
  // The last save failed: the submit action repeats it.
  failed: boolean;
  duplicateMatchId?: string | null;
  replayed?: { id: string; title: string };
  isSubmitting: boolean;
  ready: boolean;
  submitLabel: string;
  submitClassName?: string;
  saveRef: Ref<HTMLButtonElement>;
  existingRef: Ref<HTMLAnchorElement>;
  onClose: () => void;
  onKeepDraft: () => void;
  onCreateSeparate: () => Promise<unknown>;
}) => {
  const duplicate = duplicateMatchId !== undefined;
  const existingItemId = replayed?.id ?? duplicateMatchId ?? undefined;
  return (
    <footer className="flex min-h-[68px] shrink-0 flex-wrap items-center justify-end gap-3 border-t border-divider py-3 pr-5 pl-7">
      {replayed ? (
        <output className="min-w-0 flex-1 text-sm text-muted-foreground">
          “{replayed.title}” was already saved. This draft is still here.
        </output>
      ) : (
        <>
          <SaveTarget
            collections={collections}
            collectionIds={collectionIds}
            counts={counts}
            duplicate={duplicate}
            narrow={error !== undefined}
          />
          {error && <SaveProblem {...error} />}
        </>
      )}
      {duplicate || replayed ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={replayed ? onClose : onKeepDraft}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={isSubmitting}
            onClick={() => {
              catchFailure(onCreateSeparate());
            }}
          >
            Create separate Item
          </Button>
          {existingItemId !== undefined && (
            <Link
              ref={existingRef}
              to="/items/$itemId"
              params={{ itemId: existingItemId }}
              className={cn(buttonVariants({ size: "lg" }))}
              onClick={onClose}
            >
              {replayed ? "Open saved Item" : "Open existing"}
            </Link>
          )}
        </>
      ) : (
        <>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            ref={saveRef}
            type="submit"
            size="lg"
            className={failed ? undefined : submitClassName}
            disabled={isSubmitting || !ready}
            aria-busy={isSubmitting || undefined}
          >
            {failed && <RotateCwIcon aria-hidden="true" />}
            {isSubmitting && "Saving…"}
            {!isSubmitting && (failed ? "Retry save" : submitLabel)}
          </Button>
        </>
      )}
    </footer>
  );
};
