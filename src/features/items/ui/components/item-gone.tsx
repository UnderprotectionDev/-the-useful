import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";

import { buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  libraryWrites,
  useInvalidateLibrary,
} from "@/lib/orpc/use-invalidate-library";

const title = "This Item is no longer here";
const reason = "It was moved to Trash or deleted.";

// An Item a list still shows after it was moved to Trash or deleted in another
// tab: its list is refreshed.
const useRefreshedList = (itemId: string, onGone?: () => void) => {
  const invalidate = useInvalidateLibrary();
  const refresh = useEffectEvent(() => {
    void invalidate(libraryWrites.trash([itemId]));
    onGone?.();
  });
  useEffect(() => {
    refresh();
  }, []);
};

// In a pane beside its list, the refreshed list selects another Item at once,
// so the message must outlive the pane.
export const ItemGoneFromList = ({ itemId }: { itemId: string }) => {
  const navigate = useNavigate();
  useRefreshedList(itemId, () => {
    toast.add({
      id: `gone-${itemId}`,
      title,
      description: reason,
      actionProps: {
        children: "Open in Trash",
        onClick: () => {
          void navigate({ to: "/trash/$itemId", params: { itemId } });
        },
      },
    });
  });
  return null;
};

export const ItemGone = ({ itemId }: { itemId: string }) => {
  useRefreshedList(itemId);
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <div className="flex flex-col gap-1">
        <p className="text-title font-semibold">{title}</p>
        <p className="text-body-sm text-muted-foreground">{reason}</p>
      </div>
      <Link
        to="/trash/$itemId"
        params={{ itemId }}
        className={buttonVariants({ variant: "outline" })}
      >
        Open in Trash
      </Link>
    </div>
  );
};
