import {
  PointerSensor,
  DragDropProvider,
  DragOverlay,
  useDragOperation,
  useDraggable,
  useDroppable,
} from "@dnd-kit/react";
import type { ReactNode } from "react";
import { z } from "zod";

// Item cards are the only drag sources; Collections on the page, in the path
// and in the pinned tabs are the drop targets. Keyboard users move Items with
// Move to, so only the pointer sensor is used.
const itemDragType = "items";

const itemDragData = z.object({
  itemIds: z.uuid().array().min(1),
  fromCollectionId: z.uuid(),
  title: z.string(),
});
export type ItemDragData = z.infer<typeof itemDragData>;

const collectionDropData = z.object({
  collectionId: z.uuid(),
  name: z.string(),
});

export const readItemDrag = (data: unknown) => itemDragData.safeParse(data);
export const readCollectionDrop = (data: unknown) =>
  collectionDropData.safeParse(data);

export const ItemDragProvider = ({ children }: { children: ReactNode }) => (
  <DragDropProvider>{children}</DragDropProvider>
);

export const useItemDrag = (id: string, data: ItemDragData) =>
  useDraggable({
    id: `item:${id}`,
    type: itemDragType,
    data,
    sensors: [PointerSensor],
  });

// `place` keeps ids unique when one Collection is a target in several places.
export const useCollectionDropTarget = (
  place: string,
  target: { id: string; name: string }
) => {
  const { source } = useDragOperation();
  const dragged = readItemDrag(source?.data);
  const own = dragged.success && dragged.data.fromCollectionId === target.id;
  const { ref, isDropTarget } = useDroppable({
    id: `${place}:${target.id}`,
    accept: itemDragType,
    data: { collectionId: target.id, name: target.name },
    disabled: own,
  });
  return {
    ref,
    isDropTarget: isDropTarget && !own,
    dragging: dragged.success && !own,
  };
};

const plural = (count: number) => `${count} ${count === 1 ? "Item" : "Items"}`;

// The ghost card follows the pointer and names the Collection it would move to.
export const ItemDragFeedback = () => {
  const { source, target } = useDragOperation();
  const dragged = readItemDrag(source?.data);
  const drop = readCollectionDrop(target?.data);
  return (
    <>
      <DragOverlay dropAnimation={null}>
        {dragged.success && (
          <div className="pointer-events-none flex w-max max-w-72 items-center gap-2.5 rounded-lg border border-border-raised bg-popover py-2 pr-3.5 pl-2 font-mono shadow-[0_24px_60px_#0000008c]">
            <span
              aria-hidden="true"
              className="grid h-[30px] w-11 shrink-0 place-items-center rounded-sm bg-card"
            >
              <span className="h-2 w-7 rounded-[3px] bg-selection" />
            </span>
            <span className="flex min-w-0 flex-col gap-[3px]">
              <span className="truncate text-[13px] leading-4 font-semibold">
                {dragged.data.itemIds.length > 1
                  ? plural(dragged.data.itemIds.length)
                  : dragged.data.title}
              </span>
              <span className="truncate text-caption text-sidebar-foreground">
                {drop.success ? (
                  <>
                    Move to{" "}
                    <span className="text-(--space-ink,var(--foreground))">
                      {drop.data.name}
                    </span>
                  </>
                ) : (
                  "Choose a Collection"
                )}
              </span>
            </span>
          </div>
        )}
      </DragOverlay>
      {dragged.success && (
        <output className="fixed bottom-6 left-1/2 z-40 flex h-10 -translate-x-1/2 items-center gap-2.5 rounded-lg border border-border-raised bg-popover px-4 font-mono text-[12px] leading-4">
          <span>Drop on a Collection, a path segment or a tab</span>
          <span aria-hidden="true" className="h-4 w-px bg-divider" />
          <span className="text-subtle-foreground">
            Release outside to cancel
          </span>
        </output>
      )}
    </>
  );
};
