import { Link } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { collectionPath } from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import { collectionColor } from "@/features/items/ui/components/capture-destination";
import type { FooterError } from "@/features/items/ui/forms/capture-status";
import { cn } from "@/lib/utils";

const FooterStatus = ({
  error,
  children,
}: {
  error?: FooterError;
  children: ReactNode;
}) =>
  error ? (
    <div
      role="alert"
      className="flex min-w-0 flex-1 items-center gap-2 text-sm"
    >
      <CircleAlertIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-destructive"
      />
      <span className="shrink-0 font-semibold text-destructive">
        {error.title}
      </span>
      <span className="line-clamp-2 min-w-0 text-muted-foreground">
        {error.messages.join(" ")}
      </span>
    </div>
  ) : (
    <p className="flex min-w-0 flex-1 items-center gap-3 text-sm text-muted-foreground">
      {children}
    </p>
  );

const Destination = ({
  collections,
  entry,
}: {
  collections: CollectionSummary[];
  entry: CollectionSummary | undefined;
}) =>
  entry ? (
    <span
      className="font-mono"
      style={{ color: collectionColor(collections, entry) }}
    >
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
  duplicateMatchId,
  replayed,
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
  duplicateMatchId?: string | null;
  replayed?: { id: string; title: string };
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
  const existingItemId = replayed?.id ?? duplicateMatchId ?? undefined;
  return (
    <footer className="flex min-h-[68px] shrink-0 flex-wrap items-center gap-3 border-t border-divider py-3 pr-5 pl-7">
      {replayed ? (
        <output className="min-w-0 flex-1 text-sm text-muted-foreground">
          “{replayed.title}” was already saved. This draft is still here.
        </output>
      ) : (
        <FooterStatus error={error}>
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
        </FooterStatus>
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
            disabled={isSubmitting || !ready}
            aria-busy={isSubmitting || undefined}
          >
            {isSubmitting ? "Saving…" : submitLabel}
          </Button>
        </>
      )}
    </footer>
  );
};
