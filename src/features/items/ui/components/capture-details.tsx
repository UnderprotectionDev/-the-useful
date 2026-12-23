import { XIcon } from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { itemTypes, stanceLabels, stances } from "@/features/items/schemas";
import type { CaptureDraft } from "@/features/items/ui/forms/capture-draft";

const labelClass = "w-21 shrink-0 text-sm text-muted-foreground";

// A field's label: a <label> for a native input, otherwise a span the
// control references.
const Row = ({
  label,
  labelId,
  htmlFor,
  children,
}: {
  label: string;
  labelId: string;
  htmlFor?: string;
  children: ReactNode;
}) => (
  <div className="flex min-h-9 shrink-0 items-center gap-3">
    {htmlFor === undefined ? (
      <span id={labelId} className={labelClass}>
        {label}
      </span>
    ) : (
      <label id={labelId} htmlFor={htmlFor} className={labelClass}>
        {label}
      </label>
    )}
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
      {children}
    </div>
  </div>
);

const ghostTrigger =
  "h-7 -ml-[9px] w-auto border-transparent bg-transparent px-2 text-sm hover:border-transparent hover:bg-highlight data-placeholder:text-subtle-foreground [&>svg]:opacity-0 hover:[&>svg]:opacity-100 focus-visible:[&>svg]:opacity-100";

const unspecified = "";

const PropertySelect = ({
  label,
  value,
  items,
  disabled,
  onChange,
}: {
  label: string;
  value: string | undefined;
  items: readonly { value: string; label: string }[];
  disabled: boolean;
  onChange: (value: string) => void;
}) => {
  const id = useId();
  return (
    <Row label={label} labelId={id}>
      <Select
        items={items}
        value={value ?? unspecified}
        disabled={disabled}
        onValueChange={(next) => {
          onChange(String(next));
        }}
      >
        <SelectTrigger
          aria-labelledby={id}
          size="sm"
          className={`${ghostTrigger} ${value === undefined || value === "unspecified" ? "text-subtle-foreground" : "text-foreground"}`}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Row>
  );
};

const TagField = ({
  tags,
  disabled,
  onChange,
}: {
  tags: string[];
  disabled: boolean;
  onChange: (tags: string[]) => void;
}) => {
  const id = useId();
  const [draft, setDraft] = useState("");
  const commit = () => {
    const added = draft
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag !== "" && !tags.includes(tag));
    if (added.length > 0) {
      onChange([...tags, ...new Set(added)]);
    }
    setDraft("");
  };
  return (
    <Row label="Tags" labelId={`${id}-label`} htmlFor={id}>
      {tags.map((tag) => (
        <span
          key={tag}
          className="flex h-6 items-center gap-1 rounded-full border border-border pr-1 pl-2 text-xs/4 text-foreground"
        >
          {tag}
          <button
            type="button"
            disabled={disabled}
            aria-label={`Remove tag ${tag}`}
            className="grid size-4 place-items-center rounded-full text-subtle-foreground hover:bg-highlight hover:text-foreground focus-visible:focus-ring"
            onClick={() => {
              onChange(tags.filter((entry) => entry !== tag));
            }}
          >
            <XIcon aria-hidden="true" className="size-2.5" />
          </button>
        </span>
      ))}
      <input
        id={id}
        aria-describedby={`${id}-hint`}
        value={draft}
        disabled={disabled}
        placeholder={tags.length ? "Add" : "Add tags"}
        className="h-7 min-w-16 flex-1 rounded-sm bg-transparent text-sm text-foreground outline-none placeholder:text-subtle-foreground focus-visible:focus-ring"
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            commit();
          } else if (
            event.key === "Backspace" &&
            draft === "" &&
            tags.length > 0
          ) {
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={commit}
      />
      <span id={`${id}-hint`} className="sr-only">
        Separate tags with commas or press Enter.
      </span>
    </Row>
  );
};

const itemTypeOptions = [
  { value: unspecified, label: "Unspecified" },
  ...itemTypes.map((type) => ({ value: type, label: type })),
];
const stanceOptions = stances.map((stance) => ({
  value: stance,
  label: stanceLabels[stance],
}));

// Paper 06.3: the document's own "Item type: Recipe ▾" beside its insert row.
export const InlineItemTypeSelect = ({
  value,
  disabled,
  onChange,
}: {
  value: CaptureDraft["itemType"];
  disabled: boolean;
  onChange: (itemType: CaptureDraft["itemType"]) => void;
}) => (
  <Select
    items={itemTypeOptions}
    value={value ?? unspecified}
    disabled={disabled}
    onValueChange={(next) => {
      onChange(itemTypes.find((type) => type === next));
    }}
  >
    <SelectTrigger
      aria-label="Item type"
      size="sm"
      className="h-7 w-auto gap-1.5 border-transparent bg-transparent px-2 text-body-sm text-muted-foreground hover:border-transparent hover:bg-highlight [&>svg]:size-3.5"
    >
      Item type:
      <span className="font-semibold text-foreground">
        <SelectValue />
      </span>
    </SelectTrigger>
    <SelectContent>
      {itemTypeOptions.map((option) => (
        <SelectItem key={option.value} value={option.value}>
          {option.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

// Optional properties: nothing here is needed to save.
export const CaptureDetails = ({
  value,
  disabled,
  itemType = true,
  onChange,
}: {
  value: Pick<CaptureDraft, "itemType" | "stance" | "tags">;
  disabled: boolean;
  // Derive Item keeps Item type in the document instead.
  itemType?: boolean;
  onChange: (
    next: Partial<Pick<CaptureDraft, "itemType" | "stance" | "tags">>
  ) => void;
}) => (
  <section
    aria-label="Optional"
    className="flex flex-col border-t border-divider pt-5"
  >
    <h3 className="pb-1.5 text-caption text-subtle-foreground">Optional</h3>
    {itemType && (
      <PropertySelect
        label="Item type"
        value={value.itemType}
        items={itemTypeOptions}
        disabled={disabled}
        onChange={(next) => {
          onChange({ itemType: itemTypes.find((type) => type === next) });
        }}
      />
    )}
    <PropertySelect
      label="Stance"
      value={value.stance ?? "unspecified"}
      items={stanceOptions}
      disabled={disabled}
      onChange={(next) => {
        onChange({ stance: stances.find((stance) => stance === next) });
      }}
    />
    <TagField
      tags={value.tags ?? []}
      disabled={disabled}
      onChange={(tags) => {
        onChange({ tags });
      }}
    />
  </section>
);
