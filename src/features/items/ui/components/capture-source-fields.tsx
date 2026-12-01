import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CaptureDraft } from "@/features/items/ui/forms/capture-draft";

export const CaptureSourceFields = ({
  source,
  index,
  disabled,
  onChange,
  onRemove,
}: {
  source: CaptureDraft["sources"][number];
  index: number;
  disabled: boolean;
  onChange: (next: CaptureDraft["sources"][number]) => void;
  onRemove: () => void;
}) => (
  <fieldset className="space-y-2 rounded-lg border p-3">
    <legend>Source {index + 1}</legend>
    {(["url", "project", "commit", "document"] as const).map((key) => (
      <div className="space-y-1" key={key}>
        <Label htmlFor={`${source.draftId}-${key}`}>
          {key === "url" ? "URL" : key.charAt(0).toUpperCase() + key.slice(1)}{" "}
          {index + 1}
        </Label>
        <Input
          id={`${source.draftId}-${key}`}
          disabled={disabled}
          value={source[key] ?? ""}
          onChange={(event) => {
            onChange({ ...source, [key]: event.target.value || undefined });
          }}
        />
      </div>
    ))}
    <Button
      variant="outline"
      type="button"
      disabled={disabled}
      onClick={onRemove}
    >
      Remove Source {index + 1}
    </Button>
  </fieldset>
);
