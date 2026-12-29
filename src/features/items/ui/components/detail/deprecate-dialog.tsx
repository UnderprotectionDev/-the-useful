import { useMutation, useQuery } from "@tanstack/react-query";
import { Minus } from "lucide-react";
import { useRef, useState } from "react";

import { keepPageFocus } from "@/components/layout/route-focus";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import {
  agentCanRevise,
  originName,
  validityLabels,
} from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { ConfirmationItem } from "@/features/items/ui/components/confirmation-item";
import {
  ConfirmationHeader,
  confirmationFrame,
} from "@/features/items/ui/components/lifecycle-confirmation";
import { isNotFound, isOutdated } from "@/lib/orpc/errors";
import { rpcQuery } from "@/lib/orpc/query";
import { useInvalidateLibrary } from "@/lib/orpc/use-invalidate-library";

import type { DeprecateOffer } from "./deprecate-offer";

// The page can be drawn again while the dialog is open, and deprecating takes
// the notice's own button away: then its twin, or the notice's first link,
// stands in for the control that opened the dialog.
const returnTarget = (trigger: HTMLElement | null) => {
  const twins = [
    ...document.querySelectorAll<HTMLElement>("[data-deprecate-offer]"),
  ].filter(
    ({ dataset }) => dataset.deprecateOffer === trigger?.dataset.deprecateOffer
  );
  return [
    trigger,
    ...twins,
    document.querySelector<HTMLElement>("[data-superseded] a"),
  ].find(
    (entry) =>
      entry?.isConnected === true &&
      entry.checkVisibility() &&
      !entry.matches(":disabled")
  );
};

const effects = (detail: ItemDetail) => [
  detail.lifecycle === "archived"
    ? "It stays out of default search for you and agents, even after you unarchive it."
    : "It leaves default search for you and agents. Search still finds it when you include Deprecated.",
  ...(detail.validity === "verified"
    ? [
        "Its current verification moves to history and won’t return if you undo Deprecated.",
      ]
    : []),
  ...(agentCanRevise(detail)
    ? [
        `${originName(detail.origin)} can no longer edit it, even if you undo Deprecated.`,
      ]
    : []),
];

// Writes only Validity, on the Revision the owner was shown. When that is no
// longer the current one, the new state is read and waits for a new answer.
const useDeprecation = (
  { item, revision: initialRevision }: DeprecateOffer,
  onDone: () => void
) => {
  const [revision, setRevision] = useState(initialRevision);
  const [changed, setChanged] = useState(false);
  const invalidate = useInvalidateLibrary();
  const read = useQuery({
    ...rpcQuery.items.detail.queryOptions({ input: { id: item.id } }),
    enabled: false,
    retry: false,
  });
  // Only a Revision loaded for this offer can be confirmed. Query owns the Item.
  const detail = read.data?.revision === revision ? read.data : undefined;
  const reload = async () => {
    const result = await read.refetch();
    setRevision(result.isSuccess ? result.data.revision : undefined);
  };
  const deprecate = useMutation(
    rpcQuery.items.setValidity.mutationOptions({
      onSuccess: async () => {
        await invalidate();
        onDone();
      },
      onError: async (error) => {
        if (isOutdated(error)) {
          setChanged(true);
          setRevision(undefined);
          await invalidate();
          await reload();
        }
      },
    })
  );
  const gone = isNotFound(read.error);
  const message = (): string | null => {
    if (read.isFetching || deprecate.isPending) {
      return null;
    }
    if (gone) {
      return "This Item is no longer in your Library.";
    }
    if (detail === undefined) {
      if (revision !== undefined && read.data !== undefined) {
        return "This Item changed. Load its current state to confirm again.";
      }
      return "Unable to load the Item’s current state. The Relationship is saved. Try again.";
    }
    if (detail.validity === "deprecated") {
      return "This Item is already Deprecated.";
    }
    if (deprecate.isError && !isOutdated(deprecate.error)) {
      return "Unable to mark the Item as Deprecated. The Relationship is saved. Try again.";
    }
    return changed
      ? "This Item changed in another session. Check its current state and confirm again."
      : null;
  };
  return {
    detail,
    loading: read.isFetching,
    saving: deprecate.isPending,
    // Nothing is left to confirm.
    settled: gone || detail?.validity === "deprecated",
    message: message(),
    proceed: () => {
      if (detail === undefined) {
        void reload();
        return;
      }
      deprecate.mutate({
        id: detail.id,
        revision: detail.revision,
        validity: "deprecated",
      });
    },
  };
};

const actionLabel = (saving: boolean, failedToLoad: boolean) => {
  if (saving) {
    return "Marking…";
  }
  return failedToLoad ? "Try again" : "Mark as Deprecated";
};

// Paper 17.3 standard confirmation, shown once the Relationship is saved.
export const DeprecateDialog = ({
  offer,
  open,
  onClose,
}: {
  offer: DeprecateOffer;
  open: boolean;
  onClose: () => void;
}) => {
  const keepRef = useRef<HTMLButtonElement>(null);
  const { detail, loading, saving, settled, message, proceed } = useDeprecation(
    offer,
    onClose
  );
  const pending = loading || saving;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(_, details) => {
        if (pending) {
          details.cancel();
          return;
        }
        onClose();
      }}
    >
      <AlertDialogContent
        initialFocus={keepRef}
        finalFocus={() => {
          const target = returnTarget(offer.trigger);
          if (target) {
            return target;
          }
          keepPageFocus();
          return false;
        }}
        className={confirmationFrame}
      >
        <ConfirmationHeader
          appearance="restore"
          title="Mark as Deprecated?"
          icon={<Minus aria-hidden="true" />}
        />
        <ConfirmationItem
          title={detail?.title ?? offer.item.title}
          content={detail?.content}
          caption={
            detail &&
            [detail.itemType, `Validity: ${validityLabels[detail.validity]}`]
              .filter(Boolean)
              .join(" · ")
          }
        />
        <AlertDialogDescription
          render={<div />}
          className="flex flex-col gap-2 text-body text-foreground"
        >
          {loading && <p>Loading the Item’s current state…</p>}
          {detail !== undefined &&
            !settled &&
            effects(detail).map((effect) => (
              <p key={effect} className="wrap-anywhere">
                {effect}
              </p>
            ))}
        </AlertDialogDescription>
        {message !== null && (
          <p role="alert" className="text-sm text-foreground">
            {message}
          </p>
        )}
        <AlertDialogFooter className="flex-row flex-wrap justify-end">
          <AlertDialogCancel ref={keepRef} disabled={pending}>
            {settled ? "Close" : "Keep as is"}
          </AlertDialogCancel>
          {!settled && (
            <AlertDialogAction
              disabled={pending}
              focusableWhenDisabled
              className="data-disabled:pointer-events-none data-disabled:opacity-disabled"
              onClick={proceed}
            >
              {detail !== undefined && <Minus aria-hidden="true" />}
              {actionLabel(saving, !loading && detail === undefined)}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
