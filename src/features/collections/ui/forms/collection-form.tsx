import type { InferClientInputs } from "@orpc/client";
import { useSelector } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Layers, Check } from "lucide-react";
import { useId, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { runFromNotice } from "@/components/layout/route-focus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { collectionPath } from "@/features/collections/hierarchy";
import { useCollectionWriteForm } from "@/features/collections/hooks/use-collection-write-form";
import {
  collectionName,
  createCollectionInput,
  moveCollectionInput,
  renameCollectionInput,
} from "@/features/collections/schemas";
import type { CollectionSummary } from "@/features/collections/schemas";
import { CollectionDestinationTree } from "@/features/collections/ui/components/collection-destination-tree";
import {
  CollectionSheet,
  CollectionSheetBody,
  CollectionSheetFooter,
} from "@/features/collections/ui/components/collection-sheet";
import type { rpc } from "@/lib/orpc/client";
import { rpcQuery } from "@/lib/orpc/query";
import {
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";

type CollectionInputs = InferClientInputs<typeof rpc>["collections"];
interface FormProps {
  collections: CollectionSummary[];
  onClose: () => void;
  returnFocus: RefObject<HTMLElement | null>;
}
type ExistingCollectionProps = FormProps & { current: CollectionSummary };

const CollectionFormLayout = ({
  title,
  submitLabel,
  path,
  summary,
  disabled,
  busy,
  error,
  initialFocus,
  returnFocus,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  submitLabel: string;
  path: string;
  summary: ReactNode;
  disabled?: boolean;
  busy: boolean;
  error?: string;
  initialFocus?: RefObject<HTMLInputElement | null>;
  returnFocus: FormProps["returnFocus"];
  onClose: () => void;
  onSubmit: () => Promise<void>;
  children: ReactNode;
}) => (
  <Sheet
    open
    onOpenChange={(open, details) => {
      if (!open && busy) {
        details.cancel();
      } else if (!open) {
        onClose();
      }
    }}
  >
    <CollectionSheet
      title={title}
      path={path}
      initialFocus={initialFocus}
      finalFocus={returnFocus}
      showCloseButton={!busy}
    >
      <form
        aria-label={title}
        className="flex min-h-0 flex-1 flex-col"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && disabled !== true) {
            void onSubmit().catch(() => {
              // Query retains the error and the form stays open.
            });
          }
        }}
      >
        <CollectionSheetBody>
          {children}
          {error !== undefined && (
            <p role="alert" className="text-sm">
              {error}
            </p>
          )}
        </CollectionSheetBody>
        <CollectionSheetFooter summary={summary}>
          <SheetClose
            render={<Button variant="outline" size="lg" />}
            disabled={busy}
          >
            Cancel
          </SheetClose>
          <Button type="submit" size="lg" disabled={busy || disabled}>
            {submitLabel}
          </Button>
        </CollectionSheetFooter>
      </form>
    </CollectionSheet>
  </Sheet>
);

interface NameInputField {
  name: string;
  state: {
    value: string | undefined;
    meta: { errors: ({ message: string } | undefined)[] };
  };
  handleChange: (value: string) => void;
  handleBlur: () => void;
}

const NameField = ({
  field,
  label = "Name",
  help,
  conflict,
  inputRef,
  selectOnFocus = false,
}: {
  field: NameInputField;
  label?: string;
  help?: string;
  conflict?: string;
  inputRef: RefObject<HTMLInputElement | null>;
  // A rename usually replaces the whole name.
  selectOnFocus?: boolean;
}) => {
  const id = useId();
  const error = field.state.meta.errors[0]?.message ?? conflict;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        ref={inputRef}
        id={id}
        name={field.name}
        required
        aria-invalid={error !== undefined}
        aria-describedby={
          (error ?? help) === undefined ? undefined : `${id}-status`
        }
        value={field.state.value ?? ""}
        onFocus={(event) => {
          if (selectOnFocus) {
            event.target.select();
          }
        }}
        onBlur={field.handleBlur}
        onChange={(event) => {
          field.handleChange(event.target.value);
        }}
        className="h-9 bg-background aria-invalid:focus-visible:outline-none"
      />
      {(error ?? help) !== undefined && (
        <p
          id={`${id}-status`}
          role={error === undefined ? undefined : "alert"}
          className="text-xs text-muted-foreground"
        >
          {error ?? help}
        </p>
      )}
    </div>
  );
};

const nameConflict = (
  collections: CollectionSummary[],
  name: string,
  parentId: string | null,
  parentName: string,
  exclude?: string
) =>
  collections.some(
    (entry) =>
      entry.id !== exclude && entry.name === name && entry.parentId === parentId
  )
    ? `${name} already exists ${parentId === null ? "at the top level" : `in ${parentName}`}. Choose another name.`
    : undefined;

export const CreateCollectionForm = ({
  collections,
  current,
  onClose,
  onCreated,
  returnFocus,
}: FormProps & {
  current?: CollectionSummary;
  // Replaces opening the new Collection (Item Inspector: add this Item to it).
  onCreated?: (created: CollectionSummary) => Promise<unknown>;
}) => {
  const nameRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const defaultValues: CollectionInputs["create"] = {
    name: "",
    parentId: current?.id ?? null,
  };
  const { form, isSubmitting, error, submit } = useCollectionWriteForm({
    defaultValues,
    schema: createCollectionInput,
    mutationOptions: rpcQuery.collections.create.mutationOptions(),
    onSaved: async (created) => {
      const { id } = created;
      if (onCreated) {
        await onCreated(created);
        onClose();
        return;
      }
      onClose();
      await navigate({
        to: "/collections/$collectionId",
        params: { collectionId: id },
      });
    },
  });
  const { parentId, name: rawName } = useSelector(
    form.store,
    (state) => state.values
  );
  const name = collectionName.safeParse(rawName).data;
  const parent = collections.find((entry) => entry.id === parentId);
  const parentPath = parent ? collectionPath(collections, parent) : "Library";
  const entryType = parentId === null ? "Space" : "Collection";
  const conflict =
    name === undefined
      ? undefined
      : nameConflict(collections, name, parentId, parent?.name ?? "");
  return (
    <CollectionFormLayout
      title={`New ${entryType}`}
      submitLabel={`Create ${entryType}`}
      path={parentPath}
      summary={
        <div className="space-y-1 text-body-sm wrap-anywhere">
          <p>
            {parentPath}
            {name !== undefined && (
              <>
                {" "}
                / <strong>{name}</strong>
              </>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {onCreated
              ? `This Item is added to the new ${entryType}.`
              : `The new ${entryType} opens after creation.`}
          </p>
        </div>
      }
      busy={isSubmitting}
      disabled={Boolean(conflict)}
      error={error}
      onSubmit={submit}
      onClose={onClose}
      initialFocus={nameRef}
      returnFocus={returnFocus}
    >
      <form.Field name="name">
        {(field) => (
          <NameField
            field={field}
            inputRef={nameRef}
            conflict={conflict}
            help={
              name === undefined
                ? undefined
                : `Name available ${parent ? `in ${parent.name}` : "at the top level"}`
            }
          />
        )}
      </form.Field>
      {current ? (
        <form.Field name="parentId">
          {(field) => (
            <CollectionDestinationTree
              label="Create inside"
              collections={collections}
              initialParent={current}
              value={field.state.value}
              onChange={field.handleChange}
              draftName={conflict === undefined ? name : undefined}
            />
          )}
        </form.Field>
      ) : (
        <div className="space-y-2">
          <p className="text-label">Parent</p>
          <div className="flex items-center gap-3 rounded-sm border border-border-raised bg-selection px-4 py-2.5">
            <Layers aria-hidden="true" className="size-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-body font-semibold">Top level</p>
              <p className="text-body-sm text-muted-foreground">
                Alongside your other Spaces
              </p>
            </div>
            <Check aria-hidden="true" className="size-4 shrink-0" />
          </div>
        </div>
      )}
    </CollectionFormLayout>
  );
};

export const RenameCollectionForm = ({
  collections,
  current,
  onClose,
  returnFocus,
}: ExistingCollectionProps) => {
  const nameRef = useRef<HTMLInputElement>(null);
  const { form, isSubmitting, error, submit } = useCollectionWriteForm({
    defaultValues: {
      id: current.id,
      name: current.name,
    } satisfies CollectionInputs["rename"],
    schema: renameCollectionInput,
    mutationOptions: rpcQuery.collections.rename.mutationOptions(),
    onSaved: onClose,
  });
  const rawName = useSelector(form.store, (state) => state.values.name);
  const name = collectionName.safeParse(rawName).data;
  const parent = collections.find((entry) => entry.id === current.parentId);
  const path = collectionPath(collections, current);
  const parentPath = parent ? collectionPath(collections, parent) : "Top level";
  const conflict =
    name === undefined
      ? undefined
      : nameConflict(
          collections,
          name,
          current.parentId,
          parent?.name ?? "",
          current.id
        );
  return (
    <CollectionFormLayout
      title="Rename Collection"
      submitLabel="Save name"
      path={path}
      summary={
        <p className="text-body-sm wrap-anywhere text-muted-foreground">
          Current path&nbsp; {path}
        </p>
      }
      busy={isSubmitting}
      error={error}
      disabled={Boolean(conflict) || name === current.name}
      onSubmit={submit}
      onClose={onClose}
      initialFocus={nameRef}
      returnFocus={returnFocus}
    >
      <form.Field name="name">
        {(field) => (
          <NameField
            field={field}
            label="Collection name"
            conflict={conflict}
            inputRef={nameRef}
            selectOnFocus
          />
        )}
      </form.Field>
      <div className="space-y-2">
        <p className="text-label">Parent</p>
        <p className="border-t border-divider pt-2.5 text-body-sm wrap-anywhere">
          {parentPath}
        </p>
      </div>
    </CollectionFormLayout>
  );
};

const plural = (count: number, one: string) =>
  `${count} ${one}${count === 1 ? "" : "s"}`;

const movesWithIt = (children: number, items: number) => {
  const parts = [
    children > 0 && plural(children, "child Collection"),
    items > 0 && plural(items, "Item"),
  ].filter((part) => part !== false);
  return parts.length === 0
    ? "It has no child Collections or Items yet."
    : `${parts.join(" and ")} ${children + items === 1 ? "moves" : "move"} with it.`;
};

export const MoveCollectionForm = ({
  collections,
  current,
  onClose,
  returnFocus,
}: ExistingCollectionProps) => {
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  const undo = useMutation(
    rpcQuery.collections.move.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: (moveError) => {
        toast.add({
          title: `Unable to move ${current.name} back. Try again.`,
          type: "error",
        });
        void refreshOutdated(moveError);
      },
    })
  );
  const { form, isSubmitting, error, submit } = useCollectionWriteForm({
    defaultValues: {
      id: current.id,
      parentId: current.parentId,
      name: current.name,
    } satisfies CollectionInputs["move"],
    schema: moveCollectionInput,
    mutationOptions: rpcQuery.collections.move.mutationOptions(),
    onSaved: (saved) => {
      onClose();
      const target = collections.find(({ id }) => id === saved.parentId);
      const toastId = toast.add({
        title:
          saved.parentId === current.parentId
            ? `Renamed to ${saved.name}`
            : `Moved ${saved.name} to ${target?.name ?? "Top level"}`,
        type: "success",
        actionProps: {
          children: "Undo",
          "aria-label": `Undo moving ${saved.name}`,
          onClick: ({ currentTarget }) => {
            runFromNotice(currentTarget, async () => {
              await undo.mutateAsync({
                id: current.id,
                parentId: current.parentId,
                name: current.name,
              });
            });
            toast.close(toastId);
          },
        },
      });
    },
  });
  const { parentId, name: rawName } = useSelector(
    form.store,
    (state) => state.values
  );
  const name = collectionName.safeParse(rawName).data;
  const renamed = name !== undefined && name !== current.name;
  const moved = parentId !== current.parentId;
  const nameRef = useRef<HTMLInputElement>(null);
  let submitLabel = "Move Collection";
  if (renamed) {
    submitLabel = moved ? "Move & rename" : "Save name";
  }
  const parent = collections.find((entry) => entry.id === parentId);
  const path = collectionPath(collections, current);
  const conflict =
    name === undefined
      ? undefined
      : nameConflict(
          collections,
          name,
          parentId,
          parent?.name ?? "",
          current.id
        );
  const overview = useQuery(
    rpcQuery.collections.listItems.queryOptions({
      input: { id: current.id, page: 0 },
    })
  ).data?.overview;
  return (
    <CollectionFormLayout
      title="Rename and move"
      submitLabel={submitLabel}
      path={path}
      summary={
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body-sm wrap-anywhere">
          <dt className="text-muted-foreground">From</dt>
          <dd>{path}</dd>
          <dt className="text-muted-foreground">To</dt>
          <dd>
            {parent ? collectionPath(collections, parent) : "Top level"} /{" "}
            <strong>{name ?? current.name}</strong>
          </dd>
          <dd className="col-start-2 text-xs text-muted-foreground">
            {overview
              ? movesWithIt(overview.children.length, overview.totalItems)
              : "Child Collections and Items move with it."}
          </dd>
        </dl>
      }
      busy={isSubmitting}
      disabled={Boolean(conflict) || (!moved && rawName === current.name)}
      error={error}
      onSubmit={submit}
      onClose={onClose}
      returnFocus={returnFocus}
      initialFocus={nameRef}
    >
      <form.Field name="name">
        {(field) => (
          <NameField
            field={field}
            label="Collection name"
            conflict={conflict}
            inputRef={nameRef}
          />
        )}
      </form.Field>
      <form.Field name="parentId">
        {(field) => (
          <CollectionDestinationTree
            label="Choose a destination"
            collections={collections}
            initialParent={current}
            value={field.state.value}
            moving={current}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
    </CollectionFormLayout>
  );
};
