import { CheckIcon, FolderIcon, PlusIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  CodeTextIcon,
  FileSheetIcon,
  LinkDraftIcon,
  PictureIcon,
  TextLinesIcon,
} from "@/components/ui/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const kindIcons = {
  Link: LinkDraftIcon,
  Text: TextLinesIcon,
  Code: CodeTextIcon,
  Image: PictureIcon,
  File: FileSheetIcon,
  Folder: FolderIcon,
  ZIP: FolderIcon,
} satisfies Record<string, LucideIcon>;

// The draft's kind, what it came from and a count: "Text · Pasted text · 4 lines".
export const CaptureKindBar = ({
  kind,
  label,
  status,
  done = false,
  muted = false,
}: {
  kind: keyof typeof kindIcons;
  label: ReactNode;
  status?: ReactNode;
  done?: boolean;
  muted?: boolean;
}) => {
  const Icon = kindIcons[kind];
  return (
    <div className="mb-1 flex h-10 shrink-0 items-center gap-3 rounded-sm border border-border-strong bg-background pr-3.5 pl-1.5">
      <span
        className={cn(
          "flex h-7 shrink-0 items-center gap-1.5 rounded-sm bg-accent px-2.5 text-sm font-semibold",
          muted ? "text-muted-foreground" : "text-foreground"
        )}
      >
        <Icon aria-hidden="true" className="size-3.5" />
        {kind}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
        {label}
      </span>
      {status !== undefined && (
        <span
          className={cn(
            "flex shrink-0 items-center gap-1.5 font-mono text-sm",
            done ? "text-success" : "text-subtle-foreground"
          )}
        >
          {done && <CheckIcon aria-hidden="true" className="size-3.5" />}
          {status}
        </span>
      )}
    </div>
  );
};

// Large editable Title with where it was derived from: "Title · from page".
export const CaptureTitle = ({
  id,
  value,
  origin,
  disabled,
  muted = false,
  bare = false,
  onChange,
  onEnter,
}: {
  id: string;
  value: string;
  origin?: string | null;
  disabled: boolean;
  muted?: boolean;
  // Paper 06.3: an unlabeled document title ruled off from its body.
  bare?: boolean;
  onChange: (value: string) => void;
  onEnter: () => void;
}) => (
  <div
    className={cn(
      "flex shrink-0 flex-col gap-1.5",
      bare && "border-b border-border pb-3"
    )}
  >
    {!bare && (
      <label
        htmlFor={id}
        className="text-caption text-subtle-foreground"
        aria-hidden="true"
      >
        {origin === undefined || origin === null
          ? "Title"
          : `Title · ${origin}`}
      </label>
    )}
    <textarea
      id={id}
      aria-label="Title"
      rows={1}
      maxLength={300}
      value={value}
      disabled={disabled}
      placeholder="Give this Item a title"
      className={cn(
        "field-sizing-content w-full resize-none rounded-sm bg-transparent text-h2 font-heavy outline-none placeholder:text-subtle-foreground focus-visible:focus-ring disabled:opacity-100 max-sm:max-h-24 max-sm:focus:max-h-none sm:text-h1",
        muted ? "text-muted-foreground" : "text-foreground"
      )}
      onChange={(event) => {
        onChange(event.target.value.replaceAll(/\r?\n/gu, " "));
      }}
      onKeyDown={(event) => {
        // Enter during IME composition only confirms the text.
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          onEnter();
        }
      }}
    />
  </div>
);

const growActions = [
  { label: "Add text", icon: TextLinesIcon, action: "paragraph" },
  { label: "Add code", icon: CodeTextIcon, action: "codeBlock" },
  { label: "Add image", icon: PictureIcon, action: "files" },
  { label: "Add file", icon: FileSheetIcon, action: "files" },
] as const;

// Grows a single-kind draft into a full document.
export const CaptureGrowLine = ({
  disabled,
  onAppend,
  onChooseFiles,
}: {
  disabled: boolean;
  onAppend: (type: "paragraph" | "codeBlock") => void;
  onChooseFiles: () => void;
}) => (
  <TooltipProvider delay={450}>
    <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
      <Button
        type="button"
        variant="ghost"
        disabled={disabled}
        className="h-auto min-h-10 max-w-full min-w-0 gap-3 px-0 text-left text-base font-normal whitespace-normal text-subtle-foreground hover:bg-transparent hover:text-muted-foreground"
        onClick={() => {
          onAppend("paragraph");
        }}
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-sm border border-border">
          <PlusIcon
            aria-hidden="true"
            className="size-3.5 stroke-[2.4] text-muted-foreground"
          />
        </span>
        Write, or drop code, images and files
      </Button>
      <div className="ml-auto flex items-center gap-0.5">
        {growActions.map(({ label, icon: Icon, action }) => (
          <Tooltip key={label}>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={label}
                  disabled={disabled}
                  className="text-subtle-foreground"
                  onClick={() => {
                    if (action === "files") {
                      onChooseFiles();
                    } else {
                      onAppend(action);
                    }
                  }}
                />
              }
            >
              <Icon aria-hidden="true" className="size-4 stroke-[2.25]" />
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        ))}
      </div>
    </div>
  </TooltipProvider>
);
