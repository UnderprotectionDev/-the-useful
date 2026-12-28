import { useSelector } from "@tanstack/react-form";
import { createClientOnlyFn } from "@tanstack/react-start";
import type { Editor } from "@tiptap/core";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  CircleAlert,
  CircleDashed,
  Lock,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";

import { LeaveQuestion } from "@/components/layout/leave-question";
import { keepPageFocus } from "@/components/layout/route-focus";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { isTextMediaType } from "@/features/assets/public";
import { webUrlMessage } from "@/features/items/content/schema";
import {
  assetReferences,
  originalText,
} from "@/features/items/content/serialization";
import {
  conflictFieldLabels,
  sourceIssue,
  sourcesValid,
  useEditItemForm,
} from "@/features/items/hooks/use-edit-item-form";
import type {
  ConflictField,
  RevisionConflict,
} from "@/features/items/hooks/use-edit-item-form";
import {
  itemTypes,
  splitTags,
  stanceLabels,
  stances,
} from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { FirstChangeNote } from "@/features/items/ui/components/detail/agent-byline";
import {
  ItemInspector,
  StoredFiles,
  TagChips,
} from "@/features/items/ui/components/detail/item-inspector";
import type { InspectorTab } from "@/features/items/ui/components/detail/item-inspector";
import {
  HeaderDivider,
  ItemHeaderPath,
  ItemMoreMenu,
  ModeSwitch,
  InspectorToggle,
} from "@/features/items/ui/components/detail/item-page-header";
import type { ItemOrigin } from "@/features/items/ui/components/detail/item-page-header";
import {
  InspectorSection,
  ItemPageLayout,
  ResponsiveInspector,
} from "@/features/items/ui/components/detail/item-page-layout";
import type { useInspectorState } from "@/features/items/ui/components/detail/item-page-layout";
import { originName } from "@/features/items/ui/components/detail/item-record-fields";
import { SharedEditor } from "@/features/items/ui/components/editor/shared-editor";
import type { SharedEditorHandle } from "@/features/items/ui/components/editor/shared-editor.client";
import { CaptureSourceFields } from "@/features/items/ui/components/source-fields";
import { linkUrlMessage } from "@/features/items/ui/forms/capture-status";
import { isNotFound, isSignedOut, signInAgain } from "@/lib/orpc/errors";
import { preloadable } from "@/lib/preloadable";
import { cn } from "@/lib/utils";

const [TemplateVariableList] = preloadable(
  createClientOnlyFn(async () => {
    const { TemplateVariableList: List } =
      await import("@/features/items/ui/components/editor/template-editor.client");
    return { default: List };
  })
);
const [SourceFiles] = preloadable(
  createClientOnlyFn(
    async () =>
      await import("@/features/items/ui/components/editor/source-files.client")
  )
);

const applicabilityFields = [
  { name: "usage", label: "Usage" },
  { name: "scope", label: "Scope" },
  { name: "compatibility", label: "Compatibility" },
] as const;

// Tag tokens over the comma-separated draft value.
const TagsField = ({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) => {
  const [draft, setDraft] = useState("");
  const tags = splitTags(value);
  const add = () => {
    const added = splitTags(draft).filter((tag) => !tags.includes(tag));
    if (added.length > 0) {
      onChange([...tags, ...new Set(added)].join(", "));
    }
    setDraft("");
  };
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-1.5 rounded-md border border-input px-1.5 py-1 focus-within:ring-2 focus-within:ring-focus-ring">
      <TagChips
        tags={tags}
        onRemove={(tag) => {
          onChange(tags.filter((entry) => entry !== tag).join(", "));
        }}
      />
      <input
        id={id}
        value={draft}
        placeholder="Add tag"
        className="h-6 min-w-20 flex-1 bg-transparent px-1 text-label outline-none placeholder:text-subtle-foreground"
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            add();
          } else if (
            event.key === "Backspace" &&
            draft === "" &&
            tags.length > 0
          ) {
            onChange(tags.slice(0, -1).join(", "));
          }
        }}
      />
    </div>
  );
};

const timeFormat = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const sourceSummary = ({
  url,
  project,
  commit,
  document,
}: RevisionConflict["latestDraft"]["sources"][number]) =>
  [url, project, commit, document].filter(Boolean).join(" · ");

// The newer revision's value of a conflicting field, as plain text.
const latestValue = (conflict: RevisionConflict, field: ConflictField) => {
  const { latestDraft, latest } = conflict;
  if (field === "content") {
    return latest.content.doc.content
      .map((node) => originalText(node))
      .join("\n");
  }
  if (field === "itemType") {
    return latestDraft.itemType ?? "Unspecified";
  }
  if (field === "stance") {
    return stanceLabels[latestDraft.stance];
  }
  if (field === "sources") {
    return latestDraft.sources.map(sourceSummary).join("\n");
  }
  return latestDraft[field];
};

// Paper 05.3 Save conflict: the newer revision's value under the field.
const LatestValue = ({
  conflict,
  field,
}: {
  conflict: RevisionConflict;
  field: ConflictField;
}) =>
  conflict.fields.includes(field) && (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-caption text-subtle-foreground">
        <span>Latest</span>
        <time
          dateTime={conflict.latest.updatedAt}
          className="font-mono text-mono-sm"
        >
          {timeFormat.format(new Date(conflict.latest.updatedAt))}
        </time>
      </div>
      <p className="line-clamp-6 rounded-sm bg-card px-3 py-2 text-label/[19px] whitespace-pre-line inset-ring inset-ring-border-raised">
        {latestValue(conflict, field) || "Empty"}
      </p>
    </div>
  );

const ContentConflict = ({ conflict }: { conflict: RevisionConflict | null }) =>
  conflict?.fields.includes("content") === true && (
    <section
      aria-label="Content conflict"
      className="flex flex-col gap-1.5 rounded-md border border-border px-4 py-3"
    >
      <p className="text-caption text-subtle-foreground">
        Content · your edits below are not saved
      </p>
      <LatestValue conflict={conflict} field="content" />
    </section>
  );

const FieldBlock = ({
  label,
  htmlFor,
  help,
  conflict = null,
  field,
  children,
}: {
  label: string;
  htmlFor: string;
  help?: ReactNode;
  conflict?: RevisionConflict | null;
  field?: ConflictField;
  children: ReactNode;
}) => {
  const conflicting =
    conflict !== null && field !== undefined && conflict.fields.includes(field);
  return (
    <div className="flex flex-col gap-1.5">
      <Label
        htmlFor={htmlFor}
        className="text-caption font-normal text-subtle-foreground"
      >
        {label}
      </Label>
      {conflicting && (
        <div className="flex items-center justify-between text-caption text-subtle-foreground">
          <span>Your value</span>
          <span>Not saved</span>
        </div>
      )}
      {children}
      {conflicting && <LatestValue conflict={conflict} field={field} />}
      {help}
    </div>
  );
};

// A Link block marks its invalid field once the refused save has rendered.
const focusContent = (editor: SharedEditorHandle | null) => {
  requestAnimationFrame(() => {
    const invalid = document.querySelector<HTMLElement>(
      '.content-editor [aria-invalid="true"]'
    );
    if (invalid) {
      invalid.focus();
    } else {
      editor?.focus();
    }
  });
};

const focusField = (id: string) => {
  const target = document.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
  target?.scrollIntoView({ block: "center" });
  target?.focus({ preventScroll: true });
};

// Why the draft can't be saved. An invalid Link block says so itself.
const refusal = (
  problem: { field?: PropertyKey; message: string } | null | undefined
): { linkProblem?: string; message?: string } =>
  problem?.message === webUrlMessage && problem.field !== "sources"
    ? { linkProblem: linkUrlMessage }
    : { message: problem?.message };

const fieldList = (fields: ConflictField[]) => {
  const labels = fields.map((field) => conflictFieldLabels[field]);
  return labels.length < 2
    ? labels.join("")
    : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;
};

const ConflictBanner = ({
  conflict,
  busy,
  onReview,
  onKeepMine,
  onUseLatest,
}: {
  conflict: RevisionConflict;
  busy: boolean;
  onReview: () => void;
  onKeepMine: () => void;
  onUseLatest: () => void;
}) => {
  const fields = fieldList(conflict.fields);
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start gap-3 rounded-md border border-border bg-card px-4 py-3.5"
    >
      <AlertTriangle
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-warning"
      />
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5 text-body-sm">
        <p className="font-medium">
          Revision conflict · a newer version was saved
        </p>
        <p className="text-muted-foreground">
          {fields} changed in another session at{" "}
          {timeFormat.format(new Date(conflict.latest.updatedAt))}. Your other
          edits are saved; only{" "}
          {conflict.fields.length === 1 ? `${fields} needs` : "these need"} a
          decision.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onReview}>
          Review changes
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={onKeepMine}
        >
          Keep mine
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={onUseLatest}
        >
          Use latest
        </Button>
      </div>
    </div>
  );
};

const verifiedAgainst = (verification: ItemDetail["verification"]) => {
  if (verification === null) {
    return "";
  }
  return verification.version === ""
    ? verification.scope
    : verification.version;
};

const SaveStatus = ({
  conflict,
  failed,
  busy,
  invalid,
}: {
  conflict: boolean;
  failed: boolean;
  busy: boolean;
  invalid: boolean;
}) => {
  let icon = <Check aria-hidden="true" className="size-3.5 text-success" />;
  let text = "Saved";
  if (conflict) {
    icon = (
      <AlertTriangle aria-hidden="true" className="size-3.5 text-warning" />
    );
    text = "Not saved · newer version exists";
  } else if (failed) {
    icon = (
      <AlertTriangle aria-hidden="true" className="size-3.5 text-warning" />
    );
    text = "Save failed";
  } else if (busy) {
    icon = (
      <CircleDashed aria-hidden="true" className="size-3.5 animate-spin" />
    );
    text = "Saving…";
  } else if (invalid) {
    icon = (
      <CircleAlert aria-hidden="true" className="size-3.5 text-destructive" />
    );
    text = "Unsaved changes";
  }
  return (
    <output className="flex items-center gap-1.5 text-label whitespace-nowrap text-muted-foreground">
      {icon}
      <span className="max-sm:sr-only">{text}</span>
    </output>
  );
};

interface SaveProblem {
  title: string;
  text: string;
  discard: string;
}

const saveProblem = (
  failed: boolean,
  error: unknown,
  conflict: boolean
): SaveProblem | null => {
  if (!failed) {
    return null;
  }
  if (conflict) {
    return {
      title: "Revision conflict · a newer version was saved",
      text: "This Item changed in another session. Your latest edits are not saved.",
      discard: "Use latest",
    };
  }
  if (isNotFound(error)) {
    return {
      title: "This Item was moved to Trash or deleted",
      text: "It changed in another session, so your latest edits are not saved. Restore it from Trash and retry, or discard them.",
      discard: "Discard edits and leave",
    };
  }
  return {
    title: isSignedOut(error) ? "You’re signed out" : "Unable to save Item",
    text: isSignedOut(error)
      ? `Your edits are still here. ${signInAgain}`
      : "Your edits are still here. Retry, or discard them.",
    discard: "Discard edits and reload",
  };
};

// Save problems above the title: a failed save or revision conflict, invalid
// fields, and a blocked navigation.
const EditBanners = ({
  problem,
  busy,
  validationMessage,
  blocker,
  onDiscard,
  decision,
}: {
  problem: SaveProblem | null;
  busy: boolean;
  validationMessage?: string;
  blocker: ReturnType<typeof useEditItemForm>["blocker"];
  onDiscard: () => void;
  // A field-level conflict waiting for Keep mine or Use latest.
  decision: ReactNode;
}) => (
  <>
    {decision}
    {problem && (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-divider bg-card px-4 py-3"
      >
        <AlertTriangle
          aria-hidden="true"
          className="size-4 shrink-0 text-warning"
        />
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-label font-semibold">{problem.title}</p>
          <p className="text-label text-muted-foreground">{problem.text}</p>
        </div>
        <Button
          variant="outline"
          type="button"
          disabled={busy}
          onClick={() => {
            onDiscard();
          }}
        >
          {problem.discard}
        </Button>
      </div>
    )}
    {validationMessage !== undefined && (
      <p role="alert" className="text-label">
        {validationMessage}
      </p>
    )}
    {blocker.blocked && (
      <LeaveQuestion
        message="Item has unsaved changes. Stay to finish saving or leave and discard unpublished edits."
        blocker={blocker}
      />
    )}
  </>
);

const EditTemplateVariables = ({
  enabled,
  editor,
}: {
  enabled: boolean;
  editor: Editor | null;
}) =>
  enabled &&
  editor !== null && (
    <Suspense>
      <TemplateVariableList editor={editor} />
    </Suspense>
  );

// Edit mode of the Item page (Paper 05.3): the same frame as Preview, with
// the title, description and Content editable in place and the properties
// in the Inspector. Changes autosave; Done leaves after the last save.
export const EditItemForm = ({
  detail,
  origin,
  inspectorState,
  initialField,
  onClose,
}: {
  detail: ItemDetail;
  origin?: ItemOrigin;
  inspectorState: ReturnType<typeof useInspectorState>;
  initialField: "title" | "notes";
  onClose: () => void;
}) => {
  const {
    form,
    editor,
    initialContent,
    editorKey,
    busy,
    conflict,
    staleConflict,
    failed,
    error,
    preservableVerification,
    save,
    keepMine,
    takeLatest,
    discard,
    blocker,
    contentChanged,
    fileChanged,
    restoreSaved,
  } = useEditItemForm(detail, onClose);
  const { open: inspectorOpen, handleOpenChange: onInspectorChange } =
    inspectorState;
  const [tab, setTab] = useState<InspectorTab>("details");
  const [activeEditor, setActiveEditor] = useState<Editor | null>(null);
  const ready = activeEditor !== null;
  const template = useSelector(
    form.store,
    (state) => state.values.itemType === "Reusable Part"
  );
  const [editingFile, setEditingFile] = useState<string | null>(null);
  // Keep the file editors mounted once opened so their edits stay on screen.
  const [filesOpened, setFilesOpened] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const prefix = useId();
  const errors = useSelector(form.store, (state) => state.errors);
  const { linkProblem, message: validationMessage } = refusal(errors[0]);
  const sourcesHeld = useSelector(
    form.store,
    (state) => !sourcesValid(state.values.sources)
  );
  // A held decision or a conflict the automatic merge could not resolve.
  const halted = conflict !== null || staleConflict;
  const sourceFiles = [
    ...new Map(
      assetReferences(initialContent.document)
        .filter(({ mediaType }) => isTextMediaType(mediaType))
        .map((file) => [file.assetId, file])
    ).values(),
  ];
  const [activeSourceIds, setActiveSourceIds] = useState(
    () => new Set(sourceFiles.map(({ assetId }) => assetId))
  );
  // Taking the latest Content starts a new editor session.
  const [sourcesFor, setSourcesFor] = useState(editorKey);
  if (sourcesFor !== editorKey) {
    setSourcesFor(editorKey);
    setActiveSourceIds(new Set(sourceFiles.map(({ assetId }) => assetId)));
  }
  useEffect(() => {
    if (initialField === "notes") {
      noteRef.current?.focus();
    } else {
      titleRef.current?.focus();
    }
  }, [initialField]);
  const file = sourceFiles.find(({ assetId }) => assetId === editingFile);
  const review = (field: string, sourceId?: string) => {
    flushSync(() => {
      setEditingFile(null);
      if (field !== "content" && field !== "title" && field !== "description") {
        onInspectorChange(true);
        setTab("details");
      }
    });
    if (field === "content") {
      focusContent(editor.current);
    } else {
      focusField(
        sourceId ??
          (field === "sources"
            ? `${form.state.values.sources[0]?.draftId}-url`
            : `${prefix}-${field}`)
      );
    }
  };
  const finish = () => {
    if (halted || !ready) {
      return;
    }
    for (const source of form.state.values.sources) {
      const issue = sourceIssue(source);
      if (issue !== null) {
        review("sources", `${source.draftId}-${issue.field}`);
        save(false);
        return;
      }
    }
    save(true, review);
  };
  const header = (
    <>
      <ItemHeaderPath detail={detail} origin={origin} stepper={false} />
      <ModeSwitch
        mode="edit"
        disabled={!ready || halted}
        onModeChange={(mode) => {
          if (mode === "preview") {
            finish();
          }
        }}
      />
      <div className="flex flex-1 basis-0 items-center justify-end gap-2">
        <SaveStatus
          conflict={halted}
          failed={failed}
          busy={busy}
          invalid={errors.length > 0 || sourcesHeld}
        />
        <HeaderDivider />
        <InspectorToggle
          everywhere
          open={inspectorOpen}
          onOpenChange={onInspectorChange}
        />
        <Button
          type="submit"
          form={`${prefix}-form`}
          disabled={!ready || halted || blocker.blocked}
        >
          {failed && !staleConflict ? (
            <span>
              Retry<span className="max-sm:sr-only"> and finish</span>
            </span>
          ) : (
            "Done"
          )}
        </Button>
        <ItemMoreMenu detail={detail} refreshing={busy} />
      </div>
    </>
  );
  const banners = (
    <EditBanners
      decision={
        conflict !== null && (
          <ConflictBanner
            conflict={conflict}
            busy={busy}
            onReview={() => {
              review(conflict.fields[0] ?? "content");
            }}
            onKeepMine={() => {
              keepMine();
              keepPageFocus();
            }}
            onUseLatest={() => {
              takeLatest();
              keepPageFocus();
            }}
          />
        )
      }
      problem={saveProblem(failed, error, staleConflict)}
      busy={busy}
      validationMessage={validationMessage}
      blocker={blocker}
      onDiscard={() => {
        void discard();
      }}
    />
  );
  const recordFields = (
    <div className="flex w-full flex-col gap-6">
      {/* The title field stands in for the page heading while editing. */}
      <h1 tabIndex={-1} className="sr-only">
        Edit Item
      </h1>
      <form.Field name="title">
        {(field) => (
          <FieldBlock
            label="Title"
            htmlFor={`${prefix}-title`}
            conflict={conflict}
            field="title"
          >
            <Textarea
              ref={titleRef}
              id={`${prefix}-title`}
              rows={1}
              value={field.state.value}
              className="-mx-2 -mb-2 field-sizing-content max-h-none min-h-0 w-auto resize-none overflow-hidden rounded-sm border-0 bg-transparent px-2 py-1 text-h1 font-bold tracking-display shadow-none focus-visible:border-transparent focus-visible:ring-0 md:text-display dark:bg-transparent"
              onKeyDown={(event) => {
                // Enter during IME composition only confirms the text.
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  focusField(`${prefix}-description`);
                }
              }}
              onChange={(event) => {
                field.handleChange(event.target.value.replaceAll("\n", " "));
              }}
            />
          </FieldBlock>
        )}
      </form.Field>
      <FirstChangeNote detail={detail} />
      <form.Field name="description">
        {(field) => (
          <FieldBlock
            label="Description"
            htmlFor={`${prefix}-description`}
            conflict={conflict}
            field="description"
          >
            <Textarea
              id={`${prefix}-description`}
              value={field.state.value}
              placeholder="What this Item is, in a sentence or two"
              className="-mx-2 -mb-1 min-h-0 w-auto resize-none rounded-sm border-0 bg-transparent px-2 py-1 text-title/[26px] text-muted-foreground shadow-none focus-visible:border-transparent focus-visible:ring-0 md:text-title dark:bg-transparent"
              onChange={(event) => {
                field.handleChange(event.target.value);
              }}
            />
          </FieldBlock>
        )}
      </form.Field>
      <ContentConflict conflict={conflict} />
    </div>
  );
  const details = (
    <>
      <EditTemplateVariables enabled={template} editor={activeEditor} />
      <StoredFiles
        detail={detail}
        selectedId={editingFile ?? undefined}
        editorFile={(stored) =>
          sourceFiles.find(
            (entry) =>
              entry.assetId === stored.assetId ||
              (entry.relativePath ?? entry.filename) ===
                (stored.relativePath ?? stored.filename)
          )?.assetId
        }
        onEdit={(assetId) => {
          setEditingFile(assetId);
          setFilesOpened(true);
        }}
      />
      <InspectorSection>
        <form.Field name="itemType">
          {(field) => (
            <FieldBlock
              label="Item type"
              htmlFor={`${prefix}-itemType`}
              conflict={conflict}
              field="itemType"
            >
              <NativeSelect
                id={`${prefix}-itemType`}
                className="w-full"
                value={field.state.value ?? ""}
                onChange={(event) => {
                  field.handleChange(
                    itemTypes.find((type) => type === event.target.value) ??
                      null
                  );
                }}
              >
                <NativeSelectOption value="">Unspecified</NativeSelectOption>
                {itemTypes.map((type) => (
                  <NativeSelectOption key={type} value={type}>
                    {type}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FieldBlock>
          )}
        </form.Field>
        <form.Field name="stance">
          {(field) => (
            <FieldBlock
              label="Stance"
              htmlFor={`${prefix}-stance`}
              conflict={conflict}
              field="stance"
              help={
                <p className="text-caption text-subtle-foreground">
                  For a Rule, specify where it applies in Scope.
                </p>
              }
            >
              <NativeSelect
                id={`${prefix}-stance`}
                className="w-full"
                value={field.state.value}
                onChange={(event) => {
                  const stance = stances.find(
                    (value) => value === event.target.value
                  );
                  if (stance !== undefined) {
                    field.handleChange(stance);
                  }
                }}
              >
                {stances.map((stance) => (
                  <NativeSelectOption key={stance} value={stance}>
                    {stanceLabels[stance]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FieldBlock>
          )}
        </form.Field>
      </InspectorSection>
      <form.Field name="sources" mode="array">
        {(field) => (
          <InspectorSection
            label="Source"
            aside={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-my-1 text-muted-foreground"
                onClick={() => {
                  field.pushValue({
                    draftId: crypto.randomUUID(),
                    url: undefined,
                    project: undefined,
                    commit: undefined,
                    document: undefined,
                  });
                }}
              >
                <Plus aria-hidden="true" />
                Add Source
              </Button>
            }
          >
            {field.state.value.map((source, index) => (
              <form.Field key={source.draftId} name={`sources[${index}]`}>
                {(entry) => (
                  <CaptureSourceFields
                    source={entry.state.value}
                    index={index}
                    disabled={false}
                    error={sourceIssue(entry.state.value)}
                    onChange={(next) => {
                      entry.handleChange({
                        ...entry.state.value,
                        ...next,
                        draftId: entry.state.value.draftId,
                      });
                    }}
                    onRemove={() => {
                      field.removeValue(index);
                    }}
                    compact
                  />
                )}
              </form.Field>
            ))}
            {conflict !== null && (
              <LatestValue conflict={conflict} field="sources" />
            )}
          </InspectorSection>
        )}
      </form.Field>
      <InspectorSection>
        <form.Field name="notes">
          {(field) => (
            <FieldBlock
              label="Your note"
              htmlFor={`${prefix}-notes`}
              conflict={conflict}
              field="notes"
            >
              <Textarea
                id={`${prefix}-notes`}
                ref={noteRef}
                value={field.state.value}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                }}
              />
            </FieldBlock>
          )}
        </form.Field>
        <form.Field name="tags">
          {(field) => (
            <FieldBlock
              label="Tags"
              htmlFor={`${prefix}-tags`}
              conflict={conflict}
              field="tags"
            >
              <TagsField
                id={`${prefix}-tags`}
                value={field.state.value}
                onChange={field.handleChange}
              />
            </FieldBlock>
          )}
        </form.Field>
      </InspectorSection>
      <InspectorSection
        label={
          <>
            Use it{" "}
            <span className="text-subtle-foreground/80">
              — Where this applies and what it needs
            </span>
          </>
        }
      >
        {applicabilityFields.map(({ name, label }) => (
          <form.Field key={name} name={name}>
            {(field) => (
              <FieldBlock
                label={label}
                htmlFor={`${prefix}-${name}`}
                conflict={conflict}
                field={name}
              >
                <Textarea
                  id={`${prefix}-${name}`}
                  rows={1}
                  value={field.state.value}
                  className="field-sizing-content min-h-8 resize-none py-1.5"
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                />
              </FieldBlock>
            )}
          </form.Field>
        ))}
      </InspectorSection>
      {preservableVerification !== null && (
        <form.Field name="preserveVerification">
          {(field) => (
            <InspectorSection>
              <div className="flex flex-col gap-2 rounded-md border border-divider bg-card px-3.5 py-3">
                <p className="flex items-center gap-2 text-label font-medium">
                  <ShieldCheck
                    aria-hidden="true"
                    className={cn(
                      "size-3.5",
                      detail.validity === "verified"
                        ? "text-success"
                        : "text-muted-foreground"
                    )}
                  />
                  {detail.validity === "verified"
                    ? "Verified against"
                    : "Last verified against"}{" "}
                  {verifiedAgainst(preservableVerification)}
                </p>
                <div className="flex items-start gap-2">
                  <Checkbox
                    id={`${prefix}-preserve-verification`}
                    checked={field.state.value}
                    aria-describedby={`${prefix}-verification-help`}
                    className="mt-0.5"
                    onCheckedChange={field.handleChange}
                  />
                  <Label
                    htmlFor={`${prefix}-preserve-verification`}
                    className="text-label font-normal"
                  >
                    Preserve verification for writing corrections only
                  </Label>
                </div>
                <p
                  id={`${prefix}-verification-help`}
                  className="text-caption/[15px] text-subtle-foreground"
                >
                  Meaning-preserving wording edits keep verification. Changes to
                  code, source files, Sources or Compatibility always require
                  reverification.
                </p>
              </div>
            </InspectorSection>
          )}
        </form.Field>
      )}
      {detail.agentDescription !== null && (
        <InspectorSection
          label="Agent explanation"
          aside={
            <span className="text-caption text-subtle-foreground">
              {detail.agentDescriptionOrigin === null
                ? "Read-only"
                : `From ${originName(detail.agentDescriptionOrigin)} · read-only`}
            </span>
          }
        >
          <p className="text-label/[19px] text-muted-foreground">
            {detail.agentDescription}
          </p>
        </InspectorSection>
      )}
      {detail.agentEditLocked === true && (
        <InspectorSection>
          <p className="flex items-center gap-2 text-label">
            <Lock
              aria-hidden="true"
              className="size-3.5 text-muted-foreground"
            />
            Protected from agent edits
          </p>
        </InspectorSection>
      )}
    </>
  );
  // The reading Inspector's tabs; Details holds the editable properties.
  const inspector = (
    <ResponsiveInspector
      label="Edit properties"
      state={inspectorState}
      initialFocus={initialField === "notes" ? noteRef : undefined}
    >
      <ItemInspector
        label="Edit properties"
        detail={detail}
        refreshing={busy}
        tab={tab}
        onTabChange={setTab}
        onClose={() => {
          onInspectorChange(false);
        }}
        details={details}
      />
    </ResponsiveInspector>
  );
  return (
    <form
      id={`${prefix}-form`}
      aria-label="Edit Item"
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        finish();
      }}
    >
      <ItemPageLayout
        header={header}
        inspector={inspector}
        readingLabel="Edit Content"
        fill
      >
        {/* Above the scrolled fields, so a failed save is never out of sight. */}
        <div className="flex shrink-0 flex-col gap-4 px-6 pt-4 *:max-w-[760px] empty:hidden max-sm:px-3 lg:pr-16 lg:pl-18">
          {banners}
        </div>
        {file !== undefined && (
          <div className="flex shrink-0 flex-col gap-4 px-6 pt-10 lg:pr-16 lg:pl-18">
            <Button
              type="button"
              variant="ghost"
              className="self-start text-muted-foreground"
              onClick={() => {
                setEditingFile(null);
              }}
            >
              <ChevronLeft aria-hidden="true" />
              Back to Item
            </Button>
          </div>
        )}
        <div
          hidden={file !== undefined}
          className="flex min-h-0 flex-1 flex-col"
        >
          <Suspense fallback={<p className="p-6">Loading Content editor…</p>}>
            <SharedEditor
              key={editorKey}
              ref={editor}
              initial={initialContent}
              disabled={false}
              layout={{
                toolbar: true,
                toolbarInBody: true,
                linkProblem,
                template: { enabled: template },
                pasteNote: !template,
                before: recordFields,
                bodyClassName:
                  "flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pt-14 pb-28 lg:pr-16 lg:pl-18 *:max-w-[760px]",
                placeholder: "Type / for a block, or drop files here",
              }}
              onReady={setActiveEditor}
              restoreSaved={restoreSaved}
              onChange={(document) => {
                if (document) {
                  const refs = new Set(
                    assetReferences(document).map(({ assetId }) => assetId)
                  );
                  setActiveSourceIds((previous) =>
                    previous.size === refs.size &&
                    [...previous].every((id) => refs.has(id))
                      ? previous
                      : refs
                  );
                }
                contentChanged();
              }}
            />
          </Suspense>
        </div>
        {filesOpened && (
          <div
            hidden={file === undefined}
            className="min-h-0 flex-1 overflow-y-auto px-6 pt-4 pb-16 [--source-max-height:none] *:max-w-[760px] lg:pr-16 lg:pl-18"
          >
            <Suspense fallback={<p>Loading source file editor…</p>}>
              <SourceFiles
                files={sourceFiles}
                activeIds={activeSourceIds}
                selectedId={editingFile ?? undefined}
                onSelect={setEditingFile}
                onChange={fileChanged}
              />
            </Suspense>
          </div>
        )}
      </ItemPageLayout>
    </form>
  );
};
