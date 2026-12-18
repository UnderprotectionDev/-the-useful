import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, MessageSquarePlus } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { z } from "zod";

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
import { Textarea } from "@/components/ui/textarea";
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
import { rpcQuery } from "@/lib/orpc/query";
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

// One draft at a time: the canvas draws its region, the panel edits its text.
export const useRegionCommentDraft = (item: CommentItem, assetId: string) => {
  const comments = item.regionComments.filter(
    (comment) => comment.assetId === assetId
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = comments.find(({ id }) => id === selectedId);
  const [draft, setDraft] = useState<{
    revision: number;
    comment?: RegionComment;
  } | null>(null);
  const trigger = useRef<{ edit: boolean; pointer: boolean }>(null);
  // The action that opened the draft takes focus back when it returns.
  const returning = useRef<"add" | "edit" | null>(null);
  const queryClient = useQueryClient();
  const mutation = useMutation(
    rpcQuery.items.saveRegionComment.mutationOptions({
      onSuccess: async (_comment, { itemId }) => {
        await queryClient.invalidateQueries({
          queryKey: rpcQuery.items.detail.key({ input: { id: itemId } }),
        });
      },
    })
  );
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
    comments,
    selected,
    setSelectedId,
    draft,
    form,
    mutation,
    trigger,
    open,
    close,
    focusOnReturn,
  };
};

export type RegionCommentDraft = ReturnType<typeof useRegionCommentDraft>;

// Drawn over the image while a draft is open.
export const RegionDraftSelection = ({
  draft,
}: {
  draft: RegionCommentDraft;
}) =>
  draft.draft !== null && !draft.mutation.isPending ? (
    <draft.form.Subscribe selector={(state) => state.values.region}>
      {(value) => {
        const preview = percentRegion.safeParse(value);
        return (
          <ImageRegionSelection
            region={preview.success ? preview.data : null}
            onSelect={(region) => {
              draft.form.setFieldValue("region", formatRegion(region));
            }}
          />
        );
      }}
    </draft.form.Subscribe>
  ) : null;

const CommentNumber = ({ value }: { value: number }) => (
  <span
    aria-hidden="true"
    className="flex size-[18px] shrink-0 items-center justify-center rounded-full bg-foreground text-[10px] font-semibold text-background tabular-nums"
  >
    {value}
  </span>
);

// Region comments for one image (Paper 05.4 Inspector): the list, then the
// composer for a new or edited comment.
export const RegionComments = ({
  draft,
  ready,
}: {
  draft: RegionCommentDraft;
  // The image has loaded, so a region can be drawn on it.
  ready: boolean;
}) => {
  const fieldId = useId();
  const { comments, selected, draft: current, form, mutation } = draft;
  const focusComment = useCallback(
    (input: HTMLTextAreaElement | null) => {
      input?.focus({ preventScroll: draft.trigger.current?.pointer });
    },
    [draft.trigger]
  );
  const editingIndex =
    current?.comment === undefined
      ? comments.length
      : comments.findIndex(({ id }) => id === current.comment?.id);
  return (
    <div className="flex flex-col gap-3">
      {comments.length > 0 && (
        <ol aria-label="Region comments" className="flex flex-col gap-0.5">
          {comments.map((comment, index) => (
            <li key={comment.id}>
              <Button
                variant="ghost"
                aria-pressed={comment.id === selected?.id}
                className="h-auto min-h-8 w-full items-start justify-start gap-2.5 px-2 py-1.5 text-left font-normal wrap-anywhere whitespace-pre-wrap aria-pressed:bg-accent"
                onClick={() => {
                  draft.setSelectedId(comment.id);
                }}
              >
                <CommentNumber value={index + 1} />
                <span className="min-w-0 flex-1">{comment.text}</span>
              </Button>
            </li>
          ))}
        </ol>
      )}
      {current === null ? (
        <div className="flex flex-wrap gap-2">
          <Button
            ref={draft.focusOnReturn("add")}
            variant="outline"
            size="sm"
            disabled={!ready}
            onClick={(event) => {
              draft.open(event);
            }}
          >
            <MessageSquarePlus aria-hidden="true" />
            Add comment
          </Button>
          {selected && (
            <Button
              ref={draft.focusOnReturn("edit")}
              variant="ghost"
              size="sm"
              onClick={(event) => {
                draft.open(event, selected);
              }}
            >
              Edit comment
            </Button>
          )}
        </div>
      ) : (
        <form
          className="flex flex-col gap-2.5"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit().catch(() => {
              // The mutation displays its error and keeps the draft open.
            });
          }}
        >
          <form.Subscribe selector={(state) => state.values.region}>
            {(region) => {
              const chosen = percentRegion.safeParse(region).success;
              return (
                <p className="flex items-center gap-2 text-label">
                  <CommentNumber value={editingIndex + 1} />
                  <span className="font-medium">
                    {chosen ? "Region selected" : "Drag over the image"}
                  </span>
                  <span className="text-subtle-foreground">
                    · {current.comment ? "Edit the comment" : "Add a comment"}
                  </span>
                </p>
              );
            }}
          </form.Subscribe>
          <form.Field name="text" validators={{ onSubmit: regionCommentText }}>
            {(field) => (
              <Field data-invalid={!field.state.meta.isValid}>
                <FieldLabel htmlFor={`${fieldId}-comment`} className="sr-only">
                  Comment
                </FieldLabel>
                <Textarea
                  id={`${fieldId}-comment`}
                  ref={focusComment}
                  placeholder="What matters in this area?"
                  disabled={mutation.isPending}
                  aria-invalid={!field.state.meta.isValid}
                  value={field.state.value}
                  maxLength={regionCommentTextLimit}
                  className="min-h-[72px]"
                  onChange={(event) => {
                    field.handleChange(event.currentTarget.value);
                  }}
                  onBlur={field.handleBlur}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <p className="text-caption/[15px] text-subtle-foreground">
            About this region only. Agents read it together with the same region
            of the original.
          </p>
          <form.Field
            name="region"
            validators={{
              onSubmit: ({ value }) =>
                percentRegion.safeParse(value).success
                  ? undefined
                  : regionError,
            }}
          >
            {(group) => (
              <Collapsible>
                <CollapsibleTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="group/region -ml-2 text-muted-foreground"
                    />
                  }
                >
                  Region in percent
                  <ChevronDown
                    aria-hidden="true"
                    className="transition-transform group-aria-expanded/region:rotate-180"
                  />
                </CollapsibleTrigger>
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
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(saving) => (
              <div className={cn("flex justify-end gap-2")}>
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
                  {saving && "Saving…"}
                  {!saving &&
                    (current.comment ? "Save comment" : "Add comment")}
                </Button>
              </div>
            )}
          </form.Subscribe>
        </form>
      )}
    </div>
  );
};
