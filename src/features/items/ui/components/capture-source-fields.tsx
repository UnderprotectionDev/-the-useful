import { PlusIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CaptureDraft } from "@/features/items/ui/forms/capture-draft";
import { bareUrl } from "@/features/items/ui/forms/capture-kind";
import type { CaptureSummary } from "@/features/items/ui/forms/capture-kind";

type DraftSource = CaptureDraft["sources"][number];
const sourceKeys = [
  { key: "url", label: "URL", placeholder: "https://…" },
  { key: "project", label: "Project", placeholder: "Repository or project" },
  { key: "commit", label: "Commit", placeholder: "Commit hash or tag" },
  { key: "document", label: "Document", placeholder: "Document or page" },
] as const;

const Caption = ({ children }: { children: string }) => (
  <span className="text-caption text-subtle-foreground">{children}</span>
);

const ContextRows = ({ summary }: { summary: CaptureSummary }) => {
  const rows = [
    ["File", summary.filename],
    ["Path", summary.relativePath],
    ["Context", summary.codeUsage],
  ].filter((row): row is [string, string] => row[1] !== undefined);
  return rows.length === 0 ? null : (
    <dl className="flex flex-col gap-1.5 pt-0.5 text-xs/4">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-center gap-2">
          <dt className="w-16 shrink-0 text-subtle-foreground">{label}</dt>
          <dd className="min-w-0 truncate font-mono text-muted-foreground first-of-type:text-foreground">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
};

// One Source with its URL, Project, Commit and Document, separate from Notes.
export const CaptureSourceAndNotes = ({
  sources,
  notes,
  summary,
  disabled,
  onSourcesChange,
  onNotesChange,
}: {
  sources: DraftSource[];
  notes: string;
  summary: CaptureSummary;
  disabled: boolean;
  onSourcesChange: (next: DraftSource[]) => void;
  onNotesChange: (next: string) => void;
}) => {
  const id = useId();
  const [source] = sources;
  const [tab, setTab] = useState<(typeof sourceKeys)[number]["key"]>(
    () =>
      sourceKeys.find(({ key }) => source?.[key] !== undefined)?.key ?? "url"
  );
  const update = (key: (typeof sourceKeys)[number]["key"], value: string) => {
    const next = {
      ...(source ?? { draftId: crypto.randomUUID() }),
      [key]: value || undefined,
    };
    onSourcesChange([next, ...sources.slice(1)]);
  };
  const fromLink = source === undefined && summary.url !== undefined;
  return (
    <section
      aria-label="Source and Notes"
      className="flex flex-col gap-3.5 border-t border-divider pt-5"
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-caption text-subtle-foreground">Source</h3>
          {source === undefined ? (
            <Caption>{fromLink ? "URL · from link" : "Optional"}</Caption>
          ) : (
            <Caption>Where it came from</Caption>
          )}
        </div>
        {source === undefined ? (
          <>
            {fromLink && (
              <p className="truncate font-mono text-sm text-muted-foreground">
                {bareUrl(summary.url ?? "")}
              </p>
            )}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={disabled}
              className="-ml-2 w-fit text-sm font-normal text-muted-foreground"
              onClick={() => {
                onSourcesChange([{ draftId: crypto.randomUUID() }]);
              }}
            >
              {fromLink ? (
                <>
                  <PlusIcon aria-hidden="true" className="size-3" />
                  Add another Source
                </>
              ) : (
                "Add source"
              )}
            </Button>
          </>
        ) : (
          <Tabs
            value={tab}
            onValueChange={(next) => {
              setTab(sourceKeys.find(({ key }) => key === next)?.key ?? "url");
            }}
            className="gap-2.5"
          >
            <TabsList
              aria-label="Source kind"
              className="flex w-full rounded-[7px] border-0 bg-accent p-0.5"
            >
              {sourceKeys.map(({ key, label }) => (
                <TabsTrigger
                  key={key}
                  value={key}
                  className="h-7 flex-1 rounded-[5px] px-0 text-xs"
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            {sourceKeys.map(({ key, label, placeholder }) => (
              <TabsContent key={key} value={key}>
                <div className="flex h-9 items-center gap-2 rounded-sm border border-border bg-background pr-1 pl-2.5 focus-within:focus-ring">
                  <input
                    aria-label={`Source ${label}`}
                    value={source[key] ?? ""}
                    disabled={disabled}
                    placeholder={placeholder}
                    className="h-full min-w-0 flex-1 bg-transparent font-mono text-xs text-foreground outline-none placeholder:font-sans placeholder:text-subtle-foreground"
                    onChange={(event) => {
                      update(key, event.target.value);
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={disabled}
                    aria-label="Remove Source"
                    onClick={() => {
                      onSourcesChange(sources.slice(1));
                    }}
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                </div>
              </TabsContent>
            ))}
            <ContextRows summary={summary} />
          </Tabs>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${id}-notes`}
          className="text-caption text-subtle-foreground"
        >
          Notes
        </label>
        <textarea
          id={`${id}-notes`}
          rows={2}
          value={notes}
          disabled={disabled}
          placeholder="Why you kept it, in your words"
          className="field-sizing-content min-h-10 w-full resize-none rounded-sm bg-transparent text-body-sm text-muted-foreground outline-none placeholder:text-subtle-foreground focus-visible:text-foreground focus-visible:focus-ring"
          onChange={(event) => {
            onNotesChange(event.target.value);
          }}
        />
      </div>
    </section>
  );
};
