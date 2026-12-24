import { CircleAlert, Link2, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CaptureDraft } from "@/features/items/ui/forms/capture-draft";
import { cn } from "@/lib/utils";

type SourceDraft = CaptureDraft["sources"][number];
const sourceKeys = ["url", "project", "commit", "document"] as const;
const keyLabel = (key: (typeof sourceKeys)[number]) =>
  key === "url" ? "URL" : key.charAt(0).toUpperCase() + key.slice(1);

const SourceInput = ({
  source,
  name,
  index,
  disabled,
  onChange,
  compact,
  error,
}: {
  source: SourceDraft;
  name: (typeof sourceKeys)[number];
  index: number;
  disabled: boolean;
  onChange: (next: SourceDraft) => void;
  compact: boolean;
  error?: string;
}) => (
  <div className="space-y-1">
    <Label
      htmlFor={`${source.draftId}-${name}`}
      className={cn(
        compact && name === "url" && "sr-only",
        compact && "text-caption font-normal text-subtle-foreground"
      )}
    >
      {keyLabel(name)} {index + 1}
    </Label>
    <div className="relative">
      {compact && name === "url" && (
        <Link2
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
        />
      )}
      <Input
        id={`${source.draftId}-${name}`}
        disabled={disabled}
        value={source[name] ?? ""}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={
          error === undefined ? undefined : `${source.draftId}-${name}-error`
        }
        className={cn(compact && name === "url" && "pl-8")}
        onChange={(event) => {
          onChange({ ...source, [name]: event.target.value || undefined });
        }}
      />
    </div>
    {error !== undefined && (
      <p
        id={`${source.draftId}-${name}-error`}
        className="flex items-start gap-1.5 pt-1 text-label"
      >
        <CircleAlert
          aria-hidden="true"
          className="mt-0.5 size-3.5 shrink-0 text-destructive"
        />
        {error}
      </p>
    )}
  </div>
);

// One Source's fields. `compact` (Item page Inspector, Paper 05.3) leads
// with the URL and folds project, commit and document away.
export const CaptureSourceFields = ({
  source,
  index,
  disabled,
  onChange,
  onRemove,
  compact = false,
  error,
}: {
  source: SourceDraft;
  index: number;
  disabled: boolean;
  onChange: (next: SourceDraft) => void;
  onRemove: () => void;
  compact?: boolean;
  error?: { field: (typeof sourceKeys)[number]; message: string } | null;
}) => {
  const [expanded, setExpanded] = useState(
    source.project !== undefined ||
      source.commit !== undefined ||
      source.document !== undefined
  );
  return compact ? (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">Source {index + 1}</legend>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <SourceInput
            source={source}
            name="url"
            index={index}
            disabled={disabled}
            onChange={onChange}
            compact
            error={error?.field === "url" ? error.message : undefined}
          />
        </div>
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label={`Remove Source ${index + 1}`}
          className="text-muted-foreground"
          disabled={disabled}
          onClick={onRemove}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <Collapsible
        open={
          expanded ||
          (error !== undefined && error !== null && error.field !== "url")
        }
        onOpenChange={setExpanded}
      >
        <CollapsibleTrigger className="rounded-xs text-caption text-subtle-foreground hover:text-foreground focus-visible:focus-ring">
          Project, commit and document
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col gap-2 pt-2">
          {sourceKeys.slice(1).map((key) => (
            <SourceInput
              key={key}
              source={source}
              name={key}
              index={index}
              disabled={disabled}
              onChange={onChange}
              compact
              error={error?.field === key ? error.message : undefined}
            />
          ))}
        </CollapsibleContent>
      </Collapsible>
    </fieldset>
  ) : (
    <fieldset className="space-y-2 rounded-md border p-3">
      <legend>Source {index + 1}</legend>
      {sourceKeys.map((key) => (
        <SourceInput
          key={key}
          source={source}
          name={key}
          index={index}
          disabled={disabled}
          onChange={onChange}
          compact={false}
        />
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
};
