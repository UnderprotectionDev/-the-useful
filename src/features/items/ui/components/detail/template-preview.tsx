import { useForm, useSelector } from "@tanstack/react-form";
import { useHydrated } from "@tanstack/react-router";
import { CheckCircle2, ChevronDown, Copy, Pencil, Plus } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import type {
  ContentDocument,
  ContentNode,
} from "@/features/items/content/schema";
import { originalText } from "@/features/items/content/serialization";
import {
  fillTemplate,
  readTemplateTargets,
  templateTokens,
} from "@/features/items/content/templates";
import type { TemplateTarget } from "@/features/items/content/templates";
import type { ItemDetail } from "@/features/items/schemas";
import { copyOriginal } from "@/features/items/ui/components/content/detail-actions";
import { DetailContent } from "@/features/items/ui/components/content/detail-content";
import { cn } from "@/lib/utils";

// Only a Reusable Part is filled; says so where the same variables would be.
export const TemplateTypeHint = ({ detail }: { detail: ItemDetail }) =>
  detail.itemType !== "Reusable Part" &&
  readTemplateTargets(detail.content).length > 0 && (
    <p className="text-body-sm text-muted-foreground">
      Set the Item type to Reusable Part to fill in the {"{{variables}}"}.
    </p>
  );

type Variable = TemplateTarget["variables"][number];
type TextNode = Extract<ContentNode, { type: "text" }>;

const Answer = ({
  name,
  value,
  defaultValue,
  block,
  disabled,
  places,
  onApply,
}: Variable & {
  value: string;
  block: boolean;
  disabled: boolean;
  places: number;
  onApply: (value: string, trigger: HTMLElement | null) => void;
}) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const provided = value.trim() !== "";
  const required = !provided && defaultValue === undefined;
  const label = provided ? value : (defaultValue ?? name);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-label={`Edit answer for ${name}`}
        data-template-answer={name}
        data-missing={required ? "" : undefined}
        className={cn(
          "relative inline-flex max-w-full items-baseline gap-1.5 rounded-sm border px-1.5 py-px align-baseline font-[inherit] leading-[inherit] wrap-anywhere whitespace-pre-wrap focus-visible:focus-ring",
          provided
            ? "border-primary/70 bg-primary/15"
            : "border-dashed border-primary/55 bg-primary/8",
          block &&
            required &&
            "flex min-h-10 w-full items-center justify-between gap-2 px-3 py-1",
          required && "text-link"
        )}
      >
        <span className="inline-flex min-w-0 items-baseline gap-1.5 text-left">
          {required && (
            <Plus aria-hidden="true" className="size-3 shrink-0 self-center" />
          )}
          <span className="min-w-0">{required ? `Add ${name}` : label}</span>
        </span>
        {!provided && defaultValue !== undefined && (
          <span className="text-caption font-normal text-muted-foreground">
            default
          </span>
        )}
        {block && required ? (
          <span className="text-caption font-normal text-muted-foreground">
            Required
          </span>
        ) : (
          !required && (
            <Pencil
              aria-hidden="true"
              className="size-3 shrink-0 self-center text-link"
            />
          )
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[352px] max-w-(--available-width) border border-border p-4"
        initialFocus={input}
      >
        <PopoverTitle>Edit answer</PopoverTitle>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const answer = input.current?.value ?? "";
            setOpen(false);
            onApply(answer, trigger.current);
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>{name}</Label>
            <Textarea
              ref={input}
              id={id}
              rows={block ? 3 : 1}
              defaultValue={value}
              placeholder={defaultValue ?? "Required"}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            {places > 1 && (
              <p className="text-caption text-muted-foreground">
                Updates {places} places
              </p>
            )}
          </div>
          <Button
            size="sm"
            variant="outline"
            type="submit"
            className="self-start"
          >
            Apply answer
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
};

// Project inline runs before rendering so tokens split by formatting still
// act as one variable. Keep each surrounding text node's original marks.
const projectTemplate = (
  document: ContentDocument,
  replacement: (name: string, block: boolean) => string | ReactElement
) => {
  const controls = new WeakMap<TextNode, ReactElement>();
  const project = (node: ContentNode): ContentNode => {
    if (!("content" in node) || !node.content) {
      return node;
    }
    if (node.type !== "paragraph" && node.type !== "heading") {
      return { ...node, content: node.content.map(project) };
    }
    const source = originalText(node);
    const matches = templateTokens(source);
    if (matches.length === 0) {
      return node;
    }
    let offset = 0;
    let matchIndex = 0;
    const content = node.content.flatMap((child): ContentNode[] => {
      const start = offset;
      offset += originalText(child).length;
      if (child.type !== "text") {
        return [child];
      }
      const parts: TextNode[] = [];
      let cursor = start;
      const keep = (from: number, to: number) => {
        if (to > from) {
          parts.push({
            ...child,
            text: child.text.slice(from - start, to - start),
          });
        }
      };
      for (
        let match = matches[matchIndex];
        match && match.from < offset;
        match = matches[matchIndex]
      ) {
        keep(cursor, match.from);
        if (match.escaped) {
          keep(Math.max(cursor, match.from + 1), Math.min(offset, match.to));
        } else if (match.from >= start) {
          const value = replacement(
            match.name,
            node.type === "paragraph" &&
              match.from === 0 &&
              match.to === source.length
          );
          if (typeof value === "string") {
            if (value !== "") {
              parts.push({ ...child, text: value });
            }
          } else {
            const marker: TextNode = {
              type: "text",
              text: child.text.slice(match.from - start, match.to - start),
            };
            controls.set(marker, value);
            parts.push(marker);
          }
        }
        cursor = match.to;
        if (cursor > offset) {
          break;
        }
        matchIndex += 1;
      }
      keep(cursor, offset);
      return parts;
    });
    return { ...node, content };
  };
  return {
    document: {
      ...document,
      doc: { ...document.doc, content: document.doc.content.map(project) },
    },
    renderText: (node: TextNode): ReactNode => controls.get(node) ?? node.text,
  };
};

const emptyAnswers: string[] = [];

export const TemplatePreview = ({
  detail,
  target,
  children,
}: {
  detail: ItemDetail;
  target: TemplateTarget;
  children: (slots: {
    actions: ReactNode;
    status: ReactNode;
    content: ReactNode;
  }) => ReactNode;
}): ReactNode => {
  const hydrated = useHydrated();
  const [view, setView] = useState<"output" | "answers" | "original">("output");
  const [copyFailed, setCopyFailed] = useState(false);
  const region = useRef<HTMLElement>(null);
  const statusButton = useRef<HTMLButtonElement>(null);
  const form = useForm({ defaultValues: { answers: emptyAnswers } });
  const entries = useSelector(form.store, (state) => state.values.answers);
  const answers = new Map(
    target.variables.map(({ name }, index) => [name, entries[index] ?? ""])
  );
  const { values, complete, output } = fillTemplate(target, answers);
  const missing = [...values].filter(([, value]) => value === undefined);
  const showingAnswers = view === "answers" || (view === "output" && !complete);
  const original = view === "original";
  const firstMissing = missing[0]?.[0];
  let message: ReactNode = `${missing.length} ${missing.length === 1 ? "answer" : "answers"} left`;
  let statusAction: ReactNode = `Go to ${firstMissing ?? ""}`;
  if (original) {
    message = "Original template";
    statusAction = "Back to preview";
  } else if (complete) {
    message = (
      <>
        <CheckCircle2 aria-hidden="true" className="size-3.5 text-success" />{" "}
        Ready to copy
      </>
    );
    statusAction = showingAnswers ? (
      "Show filled output"
    ) : (
      <>
        <Pencil aria-hidden="true" className="size-3.5" /> Change answers
      </>
    );
  }
  const occurrences = new Map<string, number>();
  for (const { name, escaped } of templateTokens(target.source)) {
    if (!escaped) {
      occurrences.set(name, (occurrences.get(name) ?? 0) + 1);
    }
  }
  const answerTriggers = (name: string) => [
    ...(region.current?.querySelectorAll<HTMLElement>(
      `[data-template-answer="${CSS.escape(name)}"]`
    ) ?? []),
  ];
  const jumpToAnswer = (name: string) => {
    const [trigger] = answerTriggers(name);
    trigger?.focus();
    trigger?.click();
  };
  const projected = original
    ? { document: detail.content }
    : projectTemplate(detail.content, (name, block) => {
        const index = target.variables.findIndex(
          (variable) => variable.name === name
        );
        const variable = target.variables[index];
        return showingAnswers && variable ? (
          <Answer
            {...variable}
            value={answers.get(name) ?? ""}
            places={occurrences.get(name) ?? 0}
            disabled={!hydrated}
            block={block}
            onApply={(value, trigger) => {
              const place =
                trigger === null ? -1 : answerTriggers(name).indexOf(trigger);
              form.setFieldValue(`answers[${index}]`, value);
              if (
                !complete &&
                missing.length === 1 &&
                missing[0]?.[0] === name &&
                value.trim() !== ""
              ) {
                setView("output");
                requestAnimationFrame(() => statusButton.current?.focus());
              } else {
                // The new value renders a new button, so the popover has
                // none to return the focus to.
                requestAnimationFrame(() =>
                  answerTriggers(name)[place]?.focus()
                );
              }
            }}
          />
        ) : (
          (values.get(name) ?? "")
        );
      });
  const copy = (text: string) => {
    setCopyFailed(false);
    void copyOriginal(text).catch(() => {
      setCopyFailed(true);
    });
  };
  const actions = (
    <div className="flex shrink-0 gap-0.5">
      <Button
        type="button"
        disabled={!hydrated || !complete}
        className="rounded-r-xs pl-3.5"
        onClick={() => {
          copy(output);
        }}
      >
        <Copy aria-hidden="true" className="size-3.5" />
        <span className="max-sm:sr-only">Copy filled text</span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              disabled={!hydrated}
              aria-label="Template copy options"
              className={cn(
                "rounded-l-xs pr-2.5 pl-2",
                !complete && "bg-primary/45 text-foreground hover:bg-primary/60"
              )}
            />
          }
        >
          <ChevronDown aria-hidden="true" className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onClick={() => {
              setView(original ? "output" : "original");
            }}
          >
            {original ? "Show template preview" : "Show original template"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              copy(target.source);
            }}
          >
            Copy original template
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
  const status = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-body-sm text-muted-foreground">
      <output className="flex items-center gap-2">{message}</output>
      <button
        ref={statusButton}
        type="button"
        disabled={!hydrated}
        className="inline-flex items-center gap-2 rounded-xs text-foreground underline underline-offset-2 focus-visible:focus-ring"
        onClick={() => {
          if (original || complete) {
            setView(showingAnswers || original ? "output" : "answers");
          } else if (firstMissing !== undefined) {
            jumpToAnswer(firstMissing);
          }
        }}
      >
        {statusAction}
      </button>
    </div>
  );
  return children({
    actions,
    status,
    content: (
      <section
        ref={region}
        aria-label="Content"
        className="flex w-full max-w-[760px] flex-col gap-3"
      >
        <div
          data-item-document=""
          className="w-full [&_h1]:text-h2 [&_h2]:text-h2 [&_p:has(>[data-missing]:only-child)]:w-full [&>div>h1+h2]:mt-2 [&>div>h2:not(:first-child)]:pt-2"
        >
          <DetailContent
            {...projected}
            contribution={detail.agentContributions}
          />
        </div>
        <p className="text-[12px]/4 text-muted-foreground">
          The original template doesn’t change.
        </p>
        {copyFailed && (
          <div className="space-y-2">
            <p role="alert">
              Copy failed. Select the text to copy it manually.
            </p>
            <Textarea
              aria-label="Original template text"
              readOnly
              value={target.source}
            />
            {complete && (
              <Textarea aria-label="Filled output" readOnly value={output} />
            )}
          </div>
        )}
      </section>
    ),
  });
};
