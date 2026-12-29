import { useQueryClient } from "@tanstack/react-query";
import { createContext, Suspense, use, useCallback, useState } from "react";
import type { ReactNode } from "react";

import type { ItemDetail } from "@/features/items/schemas";
import { isNotFound } from "@/lib/orpc/errors";
import { rpcQuery } from "@/lib/orpc/query";
import { preloadable } from "@/lib/preloadable";

export interface DeprecateOffer {
  item: Pick<ItemDetail, "id" | "title">;
  revision?: number;
  trigger: HTMLElement | null;
}

const [DeprecateDialog, preloadDialog] = preloadable(async () => {
  const { DeprecateDialog: Dialog } = await import("./deprecate-dialog");
  return { default: Dialog };
});

const useLatestDetail = () => {
  const client = useQueryClient();
  return async (id: string) =>
    await client.query({
      ...rpcQuery.items.detail.queryOptions({ input: { id } }),
      staleTime: 0,
    });
};

const OfferContext = createContext<((offer: DeprecateOffer) => void) | null>(
  null
);

// Held above the Item page, which is drawn again when the Item changes.
export const DeprecateOfferProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [offer, setOffer] = useState<DeprecateOffer & { opening: number }>();
  const [open, setOpen] = useState(false);
  const show = useCallback((next: DeprecateOffer) => {
    setOffer((previous) => ({
      ...next,
      opening: (previous?.opening ?? 0) + 1,
    }));
    setOpen(true);
  }, []);
  return (
    <OfferContext value={show}>
      {children}
      {offer && (
        <Suspense>
          <DeprecateDialog
            key={offer.opening}
            offer={offer}
            open={open}
            onClose={() => {
              setOpen(false);
            }}
          />
        </Suspense>
      )}
    </OfferContext>
  );
};

export const useDeprecateOffer = () => {
  const show = use(OfferContext);
  if (show === null) {
    throw new Error("A Deprecated offer requires its Item page provider.");
  }
  return show;
};

// Reads the superseded Item once its Relationship is saved. Returns what opens
// the offer, or nothing when the Item is already Deprecated or in Trash. A
// failed read still opens it, so the owner can try again there.
export const usePrepareDeprecateOffer = () => {
  const show = useDeprecateOffer();
  const latest = useLatestDetail();
  return async (offer: Omit<DeprecateOffer, "revision">) => {
    try {
      const [detail] = await Promise.all([
        latest(offer.item.id),
        preloadDialog(),
      ]);
      return detail.validity === "deprecated"
        ? undefined
        : () => {
            show({ ...offer, revision: detail.revision });
          };
    } catch (error) {
      return isNotFound(error)
        ? undefined
        : () => {
            show(offer);
          };
    }
  };
};
