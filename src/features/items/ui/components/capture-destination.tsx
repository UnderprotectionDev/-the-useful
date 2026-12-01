import { useId } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { collectionPath } from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";

export const CaptureDestination = ({
  collections,
  selected,
  disabled,
  onChange,
}: {
  collections: CollectionSummary[];
  selected: string[];
  disabled: boolean;
  onChange: (next: string[]) => void;
}) => {
  const id = useId();
  const selectedIds = new Set(selected);
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 font-medium">Destination</legend>
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-inbox`}
          checked={selected.length === 0}
          disabled={disabled}
          onCheckedChange={() => {
            onChange([]);
          }}
        />
        <Label htmlFor={`${id}-inbox`}>Inbox</Label>
      </div>
      <div className="max-h-32 space-y-3 overflow-y-auto p-1">
        {collections.map((entry) => (
          <div key={entry.id} className="flex items-center gap-2">
            <Checkbox
              id={`${id}-${entry.id}`}
              checked={selectedIds.has(entry.id)}
              disabled={disabled}
              onCheckedChange={(checked) => {
                onChange(
                  checked
                    ? [...selected, entry.id]
                    : selected.filter((target) => target !== entry.id)
                );
              }}
            />
            <Label htmlFor={`${id}-${entry.id}`}>
              {collectionPath(collections, entry)}
            </Label>
          </div>
        ))}
      </div>
    </fieldset>
  );
};
