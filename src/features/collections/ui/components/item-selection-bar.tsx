import { useForm, useSelector } from "@tanstack/react-form";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQueryClient } from "@tanstack/react-query";
import { FolderPlus, Tag, Trash2, X } from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "@/components/ui/toast";
import { useItemActions } from "@/features/collections/hooks/use-item-actions";
import type { CollectionSummary } from "@/features/collections/schemas";
import { CollectionPicker } from "@/features/collections/ui/components/collection-picker";
import { splitTags, typedTags } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

type Picker = "move" | "add" | "tag";

// Arrow into a bar, as in Paper's Move to icon.
const MoveIcon = ({ className }: { className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2.5 8h9M8.5 4.5L12 8l-3.5 3.5M14 3v10" />
  </svg>
);

export const ItemMoveIcon = MoveIcon;

// On a phone every action is its icon, so the whole bar fits.
const actionClass =
  "h-[34px] shrink-0 gap-[7px] rounded-[9px] px-3 max-sm:size-9 max-sm:p-0 max-sm:[&_svg]:size-4! text-[12px] font-normal text-sidebar-foreground hover:bg-selection hover:text-foreground aria-expanded:bg-selection aria-expanded:text-foreground [&_svg]:size-[13px] [&_svg]:text-muted-foreground hover:[&_svg]:text-foreground";

const PickerAction = ({
  name,
  open,
  onOpenChange,
  label,
  icon,
  children,
  disabled,
}: {
  name: Picker;
  open: Picker | null;
  onOpenChange: (next: Picker | null) => void;
  label: string;
  icon: ReactNode;
  children: ReactNode;
  disabled: boolean;
}) => (
  <Popover
    open={open === name}
    onOpenChange={(next) => {
      onOpenChange(next ? name : null);
    }}
  >
    <PopoverTrigger
      disabled={disabled}
      render={<Button variant="ghost" className={actionClass} />}
    >
      {icon}
      <span className="max-sm:sr-only">{label}</span>
    </PopoverTrigger>
    <PopoverContent
      aria-label={label.replace("…", "")}
      side="top"
      sideOffset={10}
      className="w-[300px] gap-0 rounded-[14px] border border-border-raised p-0 font-mono"
    >
      {children}
    </PopoverContent>
  </Popover>
);

const TagForm = ({
  disabled,
  onSubmit,
}: {
  disabled: boolean;
  onSubmit: (tags: string[]) => void;
}) => {
  const id = useId();
  const form = useForm({
    defaultValues: { tags: "" },
    onSubmit: ({ value }) => {
      const tags = splitTags(value.tags);
      if (tags.length > 0) {
        onSubmit(tags);
      }
    },
  });
  const empty = useSelector(
    form.store,
    (state) => splitTags(state.values.tags).length === 0
  );
  return (
    <form
      className="flex flex-col gap-2 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <label htmlFor={id} className="text-caption text-subtle-foreground">
        Add Tags, separated by commas
      </label>
      <form.Field name="tags" validators={{ onSubmit: typedTags }}>
        {(field) => (
          <Field data-invalid={!field.state.meta.isValid}>
            <Input
              id={id}
              aria-invalid={!field.state.meta.isValid}
              aria-describedby={
                field.state.meta.isValid ? undefined : `${id}-error`
              }
              value={field.state.value}
              maxLength={1000}
              placeholder="navigation, mobile"
              onChange={(event) => {
                field.handleChange(event.target.value);
              }}
            />
            <FieldError id={`${id}-error`} errors={field.state.meta.errors} />
          </Field>
        )}
      </form.Field>
      <Button type="submit" disabled={disabled || empty}>
        <Tag aria-hidden="true" />
        Add Tags
      </Button>
    </form>
  );
};

// Floating bar for the selected Items of one Collection. "Select all" names
// its scope and covers every direct Item, not just the loaded page.
export const ItemSelectionBar = ({
  current,
  collections,
  selected,
  directItems,
  onSelectAll,
  onClear,
}: {
  current: CollectionSummary;
  collections: CollectionSummary[];
  selected: string[];
  directItems: number;
  onSelectAll: (ids: string[]) => void;
  onClear: () => void;
}) => {
  const client = useQueryClient();
  const actions = useItemActions();
  const [picker, setPicker] = useState<Picker | null>(null);
  const [selectingAll, setSelectingAll] = useState(false);
  useHotkey("Escape", onClear, {
    enabled: picker === null,
    ignoreDefaultPrevented: true,
  });
  const run = async (write: () => Promise<boolean>) => {
    if (await write()) {
      setPicker(null);
      onClear();
    }
  };
  const selectAll = async () => {
    setSelectingAll(true);
    try {
      onSelectAll(
        await client.query(
          rpcQuery.collections.itemIds.queryOptions({
            input: { id: current.id },
            // A batch write must not reach Items another tab or an Agent moved.
            staleTime: 0,
          })
        )
      );
      setSelectingAll(false);
    } catch {
      setSelectingAll(false);
      toast.add({
        title: "Unable to select all Items. Try again.",
        type: "error",
      });
    }
  };
  const busy = actions.pending || selectingAll;
  const allSelected = selected.length >= directItems;
  return (
    <div
      role="toolbar"
      aria-label="Selected Items"
      className="fixed bottom-6 left-1/2 z-40 flex h-[52px] max-w-[calc(100vw-5rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-[14px] border border-border-raised bg-popover pr-2 pl-4 font-mono text-[12px] leading-4 shadow-[0_24px_60px_#0000008c] max-sm:bottom-4 max-sm:w-[calc(100vw-1.5rem)] max-sm:max-w-none max-sm:gap-0 max-sm:pr-1 max-sm:pl-3"
    >
      <output
        aria-live="polite"
        className="shrink-0 text-[13px] font-semibold whitespace-nowrap"
      >
        {selected.length} selected
      </output>
      <Button
        variant="ghost"
        disabled={busy || allSelected}
        className={cn(
          "ml-1 h-[34px] shrink-0 gap-0 rounded-[9px] px-2 text-[12px] font-normal whitespace-pre text-subtle-foreground hover:text-foreground max-sm:mr-auto",
          allSelected && "disabled:opacity-100"
        )}
        onClick={() => {
          void selectAll();
        }}
      >
        {!allSelected && <span className="max-sm:sr-only">Select </span>}
        {allSelected ? `All ${directItems}` : `all ${directItems}`}
        <span className="max-sm:sr-only">{` in ${current.name}`}</span>
      </Button>
      <span
        aria-hidden="true"
        className="mx-2.5 h-5 w-px shrink-0 bg-divider max-sm:hidden"
      />
      <PickerAction
        name="move"
        open={picker}
        onOpenChange={setPicker}
        label="Move to…"
        icon={<MoveIcon />}
        disabled={busy}
      >
        <CollectionPicker
          label="Move to"
          collections={collections}
          currentId={current.id}
          disabled={busy}
          onSelect={(target) => {
            void run(
              async () =>
                await actions.move(
                  {
                    itemIds: selected,
                    fromCollectionId: current.id,
                    toCollectionId: target.id,
                  },
                  target.name
                )
            );
          }}
        />
      </PickerAction>
      <PickerAction
        name="add"
        open={picker}
        onOpenChange={setPicker}
        label="Add to Collection"
        icon={<FolderPlus />}
        disabled={busy}
      >
        <CollectionPicker
          label="Add to Collection"
          collections={collections}
          currentId={current.id}
          disabled={busy}
          onSelect={(target) => {
            void run(
              async () =>
                await actions.add(
                  { itemIds: selected, collectionId: target.id },
                  target.name
                )
            );
          }}
        />
      </PickerAction>
      <PickerAction
        name="tag"
        open={picker}
        onOpenChange={setPicker}
        label="Tag"
        icon={<Tag />}
        disabled={busy}
      >
        <TagForm
          disabled={busy}
          onSubmit={(tags) => {
            void run(async () => await actions.tag(selected, tags));
          }}
        />
      </PickerAction>
      <Button
        variant="ghost"
        disabled={busy}
        className={cn(
          actionClass,
          "text-destructive hover:text-destructive [&_svg]:text-destructive hover:[&_svg]:text-destructive"
        )}
        onClick={() => {
          void run(async () => await actions.trash(selected));
        }}
      >
        <Trash2 aria-hidden="true" />
        <span className="max-sm:sr-only">Move to Trash</span>
      </Button>
      <span
        aria-hidden="true"
        className="mx-1.5 h-5 w-px shrink-0 bg-divider max-sm:mx-0.5"
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label="Clear selection"
        className="size-[34px] shrink-0 rounded-[9px] text-muted-foreground"
        onClick={onClear}
      >
        <X aria-hidden="true" className="size-3" />
      </Button>
    </div>
  );
};
