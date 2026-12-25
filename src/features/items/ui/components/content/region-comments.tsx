import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import type { CSSProperties, MouseEvent } from "react";
import { z } from "zod";

import { runFromNotice } from "@/components/layout/route-focus";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Field,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  imageRegion,
  regionCommentText,
  regionCommentTextLimit,
} from "@/features/items/schemas";
import type {
  ImageRegion,
  ItemDetail,
  RegionComment,
} from "@/features/items/schemas";
import { DiscardDraftDialog } from "@/features/items/ui/components/discard-draft-dialog";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { rpcQuery } from "@/lib/orpc/query";
import {
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";
import { cn } from "@/lib/utils";

import { ImageRegionSelection } from "./image-regions";

const regionFields = [
  ["x", "Left"],
  ["y", "Top"],
  ["width", "Width"],
  ["height", "Height"],
] as const;
const percent = z
  .string()
  .min(1)
  .transform((value) => Number((Number(value) / 100).toPrecision(15)));
const percentRegion = z
  .object({ x: percent, y: percent, width: percent, height: percent })
  .pipe(imageRegion);
const formatPercent = (value: number) =>
  String(Number((value * 100).toPrecision(15)));
const formatRegion = ({ x, y, width, height }: ImageRegion) => ({
  x: formatPercent(x),
  y: formatPercent(y),
  width: formatPercent(width),
  height: formatPercent(height),
});
const draftValues = (comment?: RegionComment) => ({
  text: comment?.text ?? "",
  region: comment
    ? formatRegion(comment.region)
    : { x: "", y: "", width: "", height: "" },
});

const regionError = "Select an area on the image.";

type CommentItem = Pick<ItemDetail, "id" | "revision" | "regionComments">;

// Deletes a comment; Undo puts the same text and region back in its place.
const useDeleteRegionComment = (onDeleted: () => void) => {
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  const report = (error: unknown, title: string) => {
    toast.add({ title, type: "error" });
    void refreshOutdated(error);
  };
  const restore = useMutation(
    rpcQuery.items.saveRegionComment.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: (error) => {
        report(
          error,
          error instanceof ORPCError && error.code === "CONFLICT"
            ? "Unable to undo. The Item changed after the comment was deleted."
            : "Unable to restore the comment. Try again."
        );
      },
    })
  );
  return useMutation(
    rpcQuery.items.deleteRegionComment.mutationOptions({
      onSuccess: async (
        { region, text, createdRevision },
        { itemId, assetId, revision }
      ) => {
        const toastId = toast.add({
          title: "Comment deleted",
          type: "success",
          actionProps: {
            children: "Undo",
            "aria-label": "Undo deleting comment",
            onClick: ({ currentTarget }) => {
              runFromNotice(
                currentTarget,
                async () =>
                  await restore.mutateAsync({
                    itemId,
                    assetId,
                    // The deletion advanced the Item by one Revision.
                    revision: revision + 1,
                    region,
                    text,
                    createdRevision,
                  })
              );
              toast.close(toastId);
            },
          },
        });
        await invalidate();
        onDeleted();
      },
      onError: (error) => {
        report(
          error,
          lifecycleErrorMessage(
            error,
            "Unable to delete the comment. Try again."
          )
        );
      },
    })
  );
};

// One draft at a time: the canvas draws its region, the panel edits its text.
export const useRegionCommentDraft = (item: CommentItem, assetId: string) => {
  const comments = item.regionComments.filter(
    (comment) => comment.assetId === assetId
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = comments.find(({ id }) => id === selectedId);
  const [draft, setDraft] = useState<{
    revision: number;
    comment?: RegionComment;
  } | null>(null);
  const editingId = draft?.comment?.id;
  const draftNumber =
    editingId === undefined
      ? comments.length + 1
      : comments.findIndex(({ id }) => id === editingId) + 1;
  const trigger = useRef<{ edit: boolean; pointer: boolean }>(null);
  const textInput = useRef<HTMLTextAreaElement>(null);
  const focusOnOpen = useCallback((input: HTMLTextAreaElement | null) => {
    textInput.current = input;
    input?.focus({ preventScroll: trigger.current?.pointer });
  }, []);
  // The action that opened the draft takes focus back when it returns.
  const returning = useRef<"add" | "edit" | null>(null);
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  const mutation = useMutation(
    rpcQuery.items.saveRegionComment.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: refreshOutdated,
    })
  );
  const deletion = useDeleteRegionComment(() => {
    returning.current = "add";
  });
  const remove = (event: MouseEvent<HTMLButtonElement>, commentId: string) => {
    trigger.current = { edit: false, pointer: event.detail !== 0 };
    deletion.mutate({
      itemId: item.id,
      assetId,
      revision: item.revision,
      commentId,
    });
  };
  const close = () => {
    returning.current = trigger.current?.edit === true ? "edit" : "add";
    setDraft(null);
  };
  // Ref for the Add and Edit buttons, which mount again when the draft closes.
  const focusOnReturn =
    (action: "add" | "edit") => (button: HTMLButtonElement | null) => {
      if (button !== null && returning.current === action) {
        returning.current = null;
        button.focus({ preventScroll: trigger.current?.pointer });
      }
    };
  const form = useForm({
    defaultValues: draftValues(draft?.comment),
    onSubmit: async ({ value }) => {
      if (draft === null) {
        return;
      }
      const initialRegion = draftValues(draft.comment).region;
      const unchanged = regionFields.every(
        ([key]) => initialRegion[key] === value.region[key]
      );
      const saved = await mutation.mutateAsync({
        itemId: item.id,
        assetId,
        revision: draft.revision,
        commentId: draft.comment?.id,
        region:
          unchanged && draft.comment
            ? draft.comment.region
            : percentRegion.parse(value.region),
        text: value.text,
      });
      setSelectedId(saved.id);
      close();
    },
  });
  // Leaving the image or Escape asks before typed text is lost; Cancel does not.
  const unsaved = () =>
    draft !== null &&
    !mutation.isPending &&
    form.state.values.text.trim() !== "" &&
    !form.state.isDefaultValue;
  const leaving = useBlocker({
    shouldBlockFn: unsaved,
    enableBeforeUnload: unsaved,
    withResolver: true,
  });
  const [dismissing, setDismissing] = useState(false);
  const dismiss = () => {
    if (dismissing || leaving.status === "blocked" || mutation.isPending) {
      return;
    }
    if (unsaved()) {
      setDismissing(true);
    } else {
      close();
    }
  };
  const question = {
    open: dismissing || leaving.status === "blocked",
    keep: () => {
      setDismissing(false);
      leaving.reset?.();
    },
    discard: () => {
      setDismissing(false);
      close();
      leaving.proceed?.();
    },
  };
  const open = (
    event: MouseEvent<HTMLButtonElement>,
    comment?: RegionComment
  ) => {
    trigger.current = {
      edit: comment !== undefined,
      pointer: event.detail !== 0,
    };
    returning.current = null;
    mutation.reset();
    form.reset(draftValues(comment));
    setDraft({ revision: item.revision, comment });
  };
  return {
    assetId,
    comments,
    hoveredId,
    setHoveredId,
    selected,
    setSelectedId,
    draft,
    draftNumber,
    form,
    mutation,
    focusOnOpen,
    focusText: () => {
      textInput.current?.focus({ preventScroll: true });
    },
    open,
    remove,
    removing: deletion.isPending,
    close,
    dismiss,
    question,
    focusOnReturn,
  };
};

export type RegionCommentDraft = ReturnType<typeof useRegionCommentDraft>;

export const RegionDraftQuestion = ({
  draft: { question },
}: {
  draft: RegionCommentDraft;
}) => (
  <DiscardDraftDialog
    open={question.open}
    onOpenChange={(open) => {
      if (!open) {
        question.keep();
      }
    }}
    onDiscard={() => {
      question.discard();
    }}
  />
);

// Drawn over the image while a draft is open.
export const RegionDraftSelection = ({
  draft,
  size,
  onDrawn,
}: {
  draft: RegionCommentDraft;
  size: { width: number; height: number };
  onDrawn: () => void;
}) =>
  draft.draft !== null && !draft.mutation.isPending ? (
    <draft.form.Subscribe selector={(state) => state.values.region}>
      {(value) => {
        const preview = percentRegion.safeParse(value);
        return (
          <ImageRegionSelection
            size={size}
            number={draft.draftNumber}
            region={preview.success ? preview.data : null}
            onSelect={(region) => {
              draft.form.setFieldValue("region", formatRegion(region));
            }}
            onDrawn={onDrawn}
          />
        );
      }}
    </draft.form.Subscribe>
  ) : null;

// The drawn part of the image, for the sheet that covers it.
const RegionCrop = ({
  assetId,
  region,
  size,
}: {
  assetId: string;
  region: ImageRegion;
  size: { width: number; height: number };
}) => {
  const style: CSSProperties & Record<`--crop-${string}`, string> = {
    "--crop-ratio": String(
      (region.width * size.width) / (region.height * size.height)
    ),
    "--crop-width": `${100 / region.width}%`,
    "--crop-height": `${100 / region.height}%`,
    "--crop-left": `${(-100 * region.x) / region.width}%`,
    "--crop-top": `${(-100 * region.y) / region.height}%`,
  };
  return (
    <div
      className="relative mx-2 mb-3 aspect-(--crop-ratio) w-[min(100%-1rem,min(10rem,18dvh)*var(--crop-ratio))] min-w-12 overflow-hidden rounded-md border border-border lg:hidden"
      style={style}
    >
      <img
        src={`/api/assets/${assetId}?view=inline`}
        alt="Selected region"
        className="absolute top-(--crop-top) left-(--crop-left) h-(--crop-height) w-(--crop-width) max-w-none"
      />
    </div>
  );
};

const RegionHint = ({ draft }: { draft: RegionCommentDraft }) => (
  <draft.form.Subscribe selector={(state) => state.values.region}>
    {(region) => (
      <p className="text-label">
        {percentRegion.safeParse(region).success
          ? "Drag to move. Resize from any edge or corner."
          : "Drag over the image to select a region."}
      </p>
    )}
  </draft.form.Subscribe>
);

// Below `lg` the panel covers the image, so it leaves while a region is drawn.
export const RegionDraftBar = ({
  draft,
  onWrite,
}: {
  draft: RegionCommentDraft;
  onWrite: () => void;
}) => (
  <div
    role="toolbar"
    aria-label="Region comment"
    className="absolute inset-x-4 bottom-6 z-30 flex flex-wrap items-center justify-end gap-2 rounded-lg border border-border bg-popover p-2 pl-3 shadow-[0_8px_24px_var(--color-scrim)] sm:mx-auto sm:max-w-md"
  >
    <div className="min-w-0 flex-1 basis-40">
      <RegionHint draft={draft} />
    </div>
    <Button
      variant="outline"
      size="sm"
      onClick={() => {
        draft.close();
      }}
    >
      Cancel
    </Button>
    <draft.form.Subscribe
      selector={(state) => percentRegion.safeParse(state.values.region).success}
    >
      {(drawn) =>
        drawn && (
          <Button size="sm" onClick={onWrite}>
            Write comment
          </Button>
        )
      }
    </draft.form.Subscribe>
  </div>
);

const CommentNumber = ({
  value,
  state,
}: {
  value: number;
  state?: "selected" | "draft";
}) => (
  <span
    aria-hidden="true"
    className={cn(
      "mt-px flex size-5 shrink-0 items-center justify-center rounded-full border border-border-raised bg-popover text-caption font-bold tabular-nums",
      state === "selected" && "border-foreground bg-foreground text-background",
      state === "draft" &&
        "border-2 border-dashed border-foreground bg-background"
    )}
  >
    {value}
  </span>
);

export const RegionComments = ({
  draft,
  size,
  onAdd,
}: {
  draft: RegionCommentDraft;
  // The image's own size, once it has loaded.
  size: { width: number; height: number } | null;
  onAdd: () => void;
}) => {
  const { comments, selected, draft: current } = draft;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-[61px] shrink-0 items-center border-b border-divider px-5 py-4">
        {current === null ? (
          <Button
            ref={draft.focusOnReturn("add")}
            variant="outline"
            size="sm"
            disabled={size === null || draft.removing}
            onClick={(event) => {
              draft.open(event);
              onAdd();
            }}
          >
            <Plus aria-hidden="true" />
            Add comment
          </Button>
        ) : (
          <RegionHint draft={draft} />
        )}
      </div>
      {current !== null && size !== null && (
        <draft.form.Subscribe selector={(state) => state.values.region}>
          {(value) => {
            const region = percentRegion.safeParse(value);
            return (
              region.success && (
                <div className="shrink-0 px-3 pt-4 lg:hidden">
                  <RegionCrop
                    assetId={draft.assetId}
                    region={region.data}
                    size={size}
                  />
                </div>
              )
            );
          }}
        </draft.form.Subscribe>
      )}
      <ScrollArea className="min-h-0 flex-1 [&>[data-slot=scroll-area-viewport]]:px-3 [&>[data-slot=scroll-area-viewport]]:py-3">
        {comments.length === 0 && current === null && (
          <p className="px-2 py-3 text-label text-muted-foreground">
            No region comments yet. Add one to point at an area of the original.
          </p>
        )}
        <ol aria-label="Region comments" className="flex flex-col gap-1">
          {comments.map((comment, index) => {
            const active = current === null && comment.id === selected?.id;
            return (
              <li key={comment.id}>
                {current?.comment?.id === comment.id ? (
                  <CommentComposer draft={draft} />
                ) : (
                  <div
                    className={cn(
                      "group/comment relative rounded-md focus-within:bg-highlight hover:bg-highlight",
                      active &&
                        "bg-selection ring-1 ring-border-raised ring-inset"
                    )}
                    onPointerEnter={() => {
                      draft.setHoveredId(comment.id);
                    }}
                    onPointerLeave={() => {
                      draft.setHoveredId(null);
                    }}
                  >
                    <Button
                      variant="ghost"
                      aria-pressed={active}
                      disabled={current !== null}
                      className="h-auto w-full items-start justify-start gap-5 px-2 py-3 pr-17 text-left text-body font-normal wrap-anywhere whitespace-pre-wrap hover:bg-transparent disabled:opacity-100!"
                      onClick={() => {
                        draft.setSelectedId(active ? null : comment.id);
                      }}
                    >
                      <CommentNumber
                        value={index + 1}
                        state={active ? "selected" : undefined}
                      />
                      <span className="min-w-0 flex-1">{comment.text}</span>
                    </Button>
                    {current === null && (
                      <div
                        className={cn(
                          "absolute top-2 right-1 flex text-muted-foreground group-focus-within/comment:opacity-100 group-hover/comment:opacity-100",
                          !active && "opacity-0"
                        )}
                      >
                        <Button
                          ref={active ? draft.focusOnReturn("edit") : undefined}
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Edit comment"
                          disabled={draft.removing}
                          onClick={(event) => {
                            draft.setSelectedId(comment.id);
                            draft.open(event, comment);
                          }}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Delete comment"
                          disabled={draft.removing}
                          onClick={(event) => {
                            draft.remove(event, comment.id);
                          }}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
          {current !== null && current.comment === undefined && (
            <li>
              <CommentComposer draft={draft} />
            </li>
          )}
        </ol>
      </ScrollArea>
      <p className="shrink-0 border-t border-divider px-5 py-4 text-label text-subtle-foreground">
        Only you can add, edit or delete comments. Agents with read access see
        each comment and its region.
      </p>
    </div>
  );
};

const CommentComposer = ({ draft }: { draft: RegionCommentDraft }) => {
  const fieldId = useId();
  const { form, mutation, draft: current } = draft;
  return (
    <div className="flex items-start gap-2 px-2 pt-0.5 pr-7 pb-3">
      <span className="pt-[11px]">
        <CommentNumber value={draft.draftNumber} state="draft" />
      </span>
      <form
        className="flex min-w-0 flex-1 flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit().catch(() => {
            // The mutation displays its error and keeps the draft open.
          });
        }}
      >
        <form.Field name="text" validators={{ onSubmit: regionCommentText }}>
          {(field) => (
            <Field data-invalid={!field.state.meta.isValid}>
              <FieldLabel htmlFor={`${fieldId}-comment`} className="sr-only">
                Comment
              </FieldLabel>
              <Textarea
                id={`${fieldId}-comment`}
                ref={draft.focusOnOpen}
                placeholder="What matters in this area?"
                disabled={mutation.isPending}
                aria-invalid={!field.state.meta.isValid}
                value={field.state.value}
                maxLength={regionCommentTextLimit}
                className={cn(
                  "min-h-[84px] rounded-sm py-2.5 text-body",
                  current?.comment && "min-h-[108px]"
                )}
                onChange={(event) => {
                  field.handleChange(event.currentTarget.value);
                }}
                onBlur={field.handleBlur}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    (event.metaKey || event.ctrlKey)
                  ) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <FieldError errors={field.state.meta.errors} />
            </Field>
          )}
        </form.Field>
        <form.Field
          name="region"
          validators={{
            onSubmit: ({ value }) =>
              percentRegion.safeParse(value).success ? undefined : regionError,
          }}
        >
          {(group) => (
            <Collapsible>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <CollapsibleTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="group/region text-muted-foreground"
                    />
                  }
                >
                  <span className="sr-only">Region in percent</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="transition-transform group-aria-expanded/region:rotate-180"
                  />
                </CollapsibleTrigger>
                <form.Subscribe selector={(state) => state.isSubmitting}>
                  {(saving) => (
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saving}
                        onClick={() => {
                          draft.close();
                        }}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" size="sm" disabled={saving}>
                        {saving ? "Saving…" : "Save"}
                      </Button>
                    </div>
                  )}
                </form.Subscribe>
              </div>
              <CollapsibleContent>
                <FieldSet className="gap-2 pt-1">
                  <FieldLegend className="sr-only">
                    Region (% of image)
                  </FieldLegend>
                  <div className="grid grid-cols-4 gap-2">
                    {regionFields.map(([key, label]) => (
                      <form.Field key={key} name={`region.${key}`}>
                        {(field) => (
                          <Field>
                            <FieldLabel
                              htmlFor={`${fieldId}-${key}`}
                              className="text-caption"
                            >
                              {label}
                            </FieldLabel>
                            <Input
                              id={`${fieldId}-${key}`}
                              type="number"
                              disabled={mutation.isPending}
                              min={0}
                              max={100}
                              step="any"
                              value={field.state.value}
                              onChange={(event) => {
                                field.handleChange(event.currentTarget.value);
                              }}
                            />
                          </Field>
                        )}
                      </form.Field>
                    ))}
                  </div>
                </FieldSet>
              </CollapsibleContent>
              <FieldError
                errors={group.state.meta.errors.map((message) => ({
                  message,
                }))}
              />
            </Collapsible>
          )}
        </form.Field>
        {mutation.isError && (
          <Alert variant="destructive">
            <AlertDescription>
              {mutation.error instanceof ORPCError &&
              mutation.error.code === "CONFLICT"
                ? "Item changed. Reopen the Item before saving your comment."
                : "Unable to save comment. Try again."}
            </AlertDescription>
          </Alert>
        )}
      </form>
    </div>
  );
};
