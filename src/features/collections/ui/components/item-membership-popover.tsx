import { Suspense } from "react";
import type { RefObject } from "react";

import { Popover, PopoverContent } from "@/components/ui/popover";
import { preloadable } from "@/lib/preloadable";

// Every Item list carries this popover; its picker loads once it opens.
const [ItemMembershipPicker] = preloadable(async () => {
  const { ItemMembershipPicker: Picker } =
    await import("./item-membership-picker");
  return { default: Picker };
});

const loading = (
  <output className="block p-3 text-caption text-muted-foreground">
    Loading Memberships…
  </output>
);

export const ItemMembershipPopover = ({
  itemId,
  anchor,
  open,
  onOpenChange,
}: {
  itemId: string;
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Popover open={open} onOpenChange={onOpenChange}>
    <PopoverContent
      aria-label="Add to Collection"
      anchor={anchor}
      align="end"
      side="bottom"
      className="w-[300px] gap-0 rounded-[14px] border border-border-raised p-0 font-mono"
    >
      <Suspense fallback={loading}>
        <ItemMembershipPicker itemId={itemId} />
      </Suspense>
    </PopoverContent>
  </Popover>
);
