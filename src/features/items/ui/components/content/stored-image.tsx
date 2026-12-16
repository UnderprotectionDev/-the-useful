import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MaximizeIcon } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useRef,
  useState,
} from "react";
import type { MouseEvent } from "react";
import { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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

import type { ImageSize } from "./image-inspector";
import { ImageRegionMarkers, ImageRegionSelection } from "./image-regions";
import { InspectImage } from "./inspect-image";

export const RegionCommentItemContext = createContext<Pick<
  ItemDetail,
  "id" | "revision" | "regionComments"
> | null>(null);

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

const regionError = "Enter a rectangle inside the image.";

export const StoredImage = ({
  assetId,
  filename,
  alt,
}: {
  assetId: string;
  filename: string;
  alt?: string | null;
}) => {
  const item = useContext(RegionCommentItemContext);
  const comments =
    item?.regionComments.filter((comment) => comment.assetId === assetId) ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = comments.find(({ id }) => id === selectedId);
  const [draft, setDraft] = useState<{
    revision: number;
    comment?: RegionComment;
  } | null>(null);
  const [size, setSize] = useState<ImageSize | null>(null);
  const [failed, setFailed] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const editorTrigger = useRef<{
    button: HTMLButtonElement;
    pointer: boolean;
  }>(null);
  const fieldId = useId();
  const recordImageSize = useCallback((image: HTMLImageElement | null) => {
    if (image && image.naturalWidth > 0 && image.naturalHeight > 0) {
      setSize({ width: image.naturalWidth, height: image.naturalHeight });
    }
  }, []);
  const focusComment = useCallback((input: HTMLTextAreaElement | null) => {
    input?.focus({ preventScroll: editorTrigger.current?.pointer });
  }, []);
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
  const closeEditor = () => {
    setDraft(null);
    requestAnimationFrame(() => editorTrigger.current?.button.focus());
  };
  const form = useForm({
    defaultValues: draftValues(draft?.comment),
    onSubmit: async ({ value }) => {
      if (item === null || draft === null) {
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
      closeEditor();
    },
  });
  const openEditor = (
    event: MouseEvent<HTMLButtonElement>,
    comment?: RegionComment
  ) => {
    if (item !== null) {
      editorTrigger.current = {
        button: event.currentTarget,
        pointer: event.detail !== 0,
      };
      mutation.reset();
      form.reset(draftValues(comment));
      setDraft({ revision: item.revision, comment });
    }
  };
  return (
    <div className="space-y-3">
      {failed ? (
        <p role="alert" className="rounded-md bg-muted p-4 text-sm">
          Preview unavailable. Download the original image to inspect it.
        </p>
      ) : (
        <>
          <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-xl">
            <img
              ref={recordImageSize}
              src={`/api/assets/${assetId}?view=inline`}
              alt={alt ?? filename}
              draggable={false}
              className="block max-h-[75vh] max-w-full object-contain"
              onLoad={(event) => {
                recordImageSize(event.currentTarget);
              }}
              onError={() => {
                setFailed(true);
              }}
            />
            <ImageRegionMarkers comments={comments} selectedId={selected?.id} />
            {draft !== null && !mutation.isPending && (
              <form.Subscribe selector={(state) => state.values.region}>
                {(value) => {
                  const preview = percentRegion.safeParse(value);
                  return (
                    <ImageRegionSelection
                      region={preview.success ? preview.data : null}
                      onSelect={(region) => {
                        form.setFieldValue("region", formatRegion(region));
                      }}
                    />
                  );
                }}
              </form.Subscribe>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              aria-label={`Inspect image: ${filename}`}
              onClick={() => {
                setInspecting(true);
              }}
            >
              <MaximizeIcon aria-hidden="true" />
              Inspect image
            </Button>
            {item !== null && (
              <Button
                variant="outline"
                disabled={size === null || draft !== null}
                onClick={(event) => {
                  openEditor(event);
                }}
              >
                Add comment
              </Button>
            )}
            {item !== null && selected && (
              <Button
                variant="outline"
                disabled={draft !== null}
                onClick={(event) => {
                  openEditor(event, selected);
                }}
              >
                Edit comment
              </Button>
            )}
          </div>
          {inspecting && (
            <InspectImage
              assetId={assetId}
              filename={filename}
              size={size}
              comments={comments}
              selectedId={selected?.id}
              onClose={() => {
                setInspecting(false);
              }}
            />
          )}
        </>
      )}
      {comments.length > 0 && (
        <ol aria-label="Region comments" className="space-y-1">
          {comments.map((comment, index) => (
            <li key={comment.id}>
              <Button
                variant={comment.id === selectedId ? "secondary" : "ghost"}
                aria-pressed={comment.id === selectedId}
                className="h-auto min-h-8 w-full justify-start text-left wrap-anywhere whitespace-pre-wrap"
                onClick={() => {
                  setSelectedId(comment.id);
                }}
              >
                <span className="shrink-0 tabular-nums">{index + 1}.</span>
                {comment.text}
              </Button>
            </li>
          ))}
        </ol>
      )}
      {draft !== null && (
        <form
          className="space-y-3 rounded-md border p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit().catch(() => {
              // The mutation displays its error and keeps the draft open.
            });
          }}
        >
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
              <FieldSet
                className="gap-2"
                aria-describedby={`${fieldId}-region-hint`}
              >
                <FieldLegend className="text-sm">
                  Region (% of image)
                </FieldLegend>
                <p
                  id={`${fieldId}-region-hint`}
                  className="text-sm text-muted-foreground"
                >
                  Drag over the image or enter the rectangle below.
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {regionFields.map(([key, label]) => (
                    <form.Field key={key} name={`region.${key}`}>
                      {(field) => (
                        <Field>
                          <FieldLabel htmlFor={`${fieldId}-${key}`}>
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
                <FieldError
                  errors={group.state.meta.errors.map((message) => ({
                    message,
                  }))}
                />
              </FieldSet>
            )}
          </form.Field>
          <form.Field name="text" validators={{ onSubmit: regionCommentText }}>
            {(field) => (
              <Field data-invalid={!field.state.meta.isValid}>
                <FieldLabel htmlFor={`${fieldId}-comment`}>Comment</FieldLabel>
                <Textarea
                  id={`${fieldId}-comment`}
                  ref={focusComment}
                  disabled={mutation.isPending}
                  aria-invalid={!field.state.meta.isValid}
                  value={field.state.value}
                  maxLength={regionCommentTextLimit}
                  onChange={(event) => {
                    field.handleChange(event.currentTarget.value);
                  }}
                  onBlur={field.handleBlur}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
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
              <div className="flex gap-2">
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={closeEditor}
                >
                  Cancel
                </Button>
              </div>
            )}
          </form.Subscribe>
        </form>
      )}
    </div>
  );
};
