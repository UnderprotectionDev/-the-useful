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

// Where the draft lands, then the actions: Save, or the duplicate decision.
export const CaptureFooter = ({
  collections,
  collectionIds,
  counts,
  error,
  failed,
  duplicateMatchId,
  isSubmitting,
  ready,
  submitLabel,
  saveRef,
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
  isSubmitting: boolean;
  ready: boolean;
  submitLabel: string;
  saveRef: Ref<HTMLButtonElement>;
  onClose: () => void;
  onKeepDraft: () => void;
  onCreateSeparate: () => Promise<unknown>;
}) => {
  const primary = collections.find(({ id }) => id === collectionIds[0]);
  const duplicate = duplicateMatchId !== undefined;
  return (
    <footer className="flex min-h-[68px] shrink-0 flex-wrap items-center justify-end gap-3 border-t border-divider py-3 pr-5 pl-7">
      <p
        className={cn(
          "flex min-w-0 flex-1 items-center gap-3 text-sm text-muted-foreground",
          error && "max-sm:basis-full"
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
      {error && <SaveProblem {...error} />}
      {duplicate ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onKeepDraft}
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
          {duplicateMatchId !== null && (
            <Link
              to="/items/$itemId"
              params={{ itemId: duplicateMatchId }}
              className={cn(buttonVariants({ size: "lg" }))}
              onClick={onClose}
            >
              Open existing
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
