import type { InferClientInputs } from "@orpc/client";
import { useSelector } from "@tanstack/react-form";
import { useHydrated } from "@tanstack/react-router";
import { useId } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  collectionPath,
  moveDestinations,
} from "@/features/collections/hierarchy";
import { useCollectionWriteForm } from "@/features/collections/hooks/use-collection-write-form";
import {
  createCollectionInput,
  moveCollectionInput,
  renameCollectionInput,
} from "@/features/collections/schemas";
import type { CollectionSummary } from "@/features/collections/schemas";
import type { rpc } from "@/lib/orpc/client";
import { rpcQuery } from "@/lib/orpc/query";

type CollectionInputs = InferClientInputs<typeof rpc>["collections"];
interface FormProps {
  collections: CollectionSummary[];
  current?: CollectionSummary;
  onClose: () => void;
}
type ExistingCollectionProps = FormProps & { current: CollectionSummary };
interface FormStatus {
  isSubmitting: boolean;
  error?: string;
  onSubmit: () => Promise<void>;
}

const CollectionFormLayout = ({
  title,
  submitLabel,
  path,
  isSubmitting,
  error,
  onSubmit,
  onClose,
  children,
}: FormStatus & {
  title: string;
  submitLabel: string;
  path?: string;
  onClose: () => void;
  children: ReactNode;
}) => {
  const hydrated = useHydrated();
  return (
    <form
      aria-label={title}
      className="max-w-md space-y-4 rounded-lg border p-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!hydrated || isSubmitting) {
          return;
        }
        void onSubmit().catch(() => {
          // Query retains RPC failures; the form stays open with its values.
        });
      }}
    >
      <h2 className="font-semibold">{title}</h2>
      {path !== undefined && (
        <p className="text-sm text-muted-foreground">{path}</p>
      )}
      {children}
      {error !== undefined && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={!hydrated || isSubmitting}>
          {submitLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={onClose}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
};

interface FormField<TValue> {
  name: string;
  state: {
    value: TValue;
    meta: { errors: ({ message: string } | undefined)[] };
  };
  handleChange: (value: TValue) => void;
  handleBlur: () => void;
}

const FieldShell = ({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: (control: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) => {
  const id = useId();
  const errorId = error === undefined ? undefined : `${id}-error`;
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        "aria-invalid": error !== undefined,
        "aria-describedby": errorId,
      })}
      {error !== undefined && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};

const NameField = ({ field }: { field: FormField<string> }) => (
  <FieldShell label="Name" error={field.state.meta.errors[0]?.message}>
    {(control) => (
      <Input
        {...control}
        name={field.name}
        required
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => {
          field.handleChange(event.target.value);
        }}
      />
    )}
  </FieldShell>
);

const CollectionSelectField = ({
  label,
  field,
  collections,
  options,
}: {
  label: string;
  field: FormField<string | null>;
  collections: CollectionSummary[];
  options: CollectionSummary[];
}) => (
  <FieldShell label={label} error={field.state.meta.errors[0]?.message}>
    {(control) => (
      <NativeSelect
        {...control}
        name={field.name}
        value={field.state.value ?? ""}
        onBlur={field.handleBlur}
        onChange={(event) => {
          field.handleChange(event.target.value || null);
        }}
      >
        <NativeSelectOption value="">No parent (Space)</NativeSelectOption>
        {options.map((entry) => (
          <NativeSelectOption key={entry.id} value={entry.id}>
            {collectionPath(collections, entry)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    )}
  </FieldShell>
);

export const CreateCollectionForm = ({
  collections,
  current,
  onClose,
}: FormProps) => {
  const defaultValues: CollectionInputs["create"] = {
    name: "",
    parentId: current?.id ?? null,
  };
  const { form, isSubmitting, error, submit } = useCollectionWriteForm({
    defaultValues,
    schema: createCollectionInput,
    mutationOptions: rpcQuery.collections.create.mutationOptions(),
    onClose,
  });
  const parentId = useSelector(form.store, (state) => state.values.parentId);
  return (
    <CollectionFormLayout
      title={parentId === null ? "New Space" : "New Collection"}
      submitLabel="Create"
      error={error}
      isSubmitting={isSubmitting}
      onSubmit={submit}
      onClose={onClose}
    >
      <form.Field name="name">
        {(field) => <NameField field={field} />}
      </form.Field>
      <form.Field name="parentId">
        {(field) => (
          <CollectionSelectField
            label="Parent"
            field={field}
            collections={collections}
            options={collections}
          />
        )}
      </form.Field>
    </CollectionFormLayout>
  );
};

export const RenameCollectionForm = ({
  collections,
  current,
  onClose,
}: ExistingCollectionProps) => {
  const defaultValues: CollectionInputs["rename"] = {
    id: current.id,
    name: current.name,
  };
  const { form, isSubmitting, error, submit } = useCollectionWriteForm({
    defaultValues,
    schema: renameCollectionInput,
    mutationOptions: rpcQuery.collections.rename.mutationOptions(),
    onClose,
  });
  return (
    <CollectionFormLayout
      title="Rename"
      submitLabel="Save"
      path={collectionPath(collections, current)}
      error={error}
      isSubmitting={isSubmitting}
      onSubmit={submit}
      onClose={onClose}
    >
      <form.Field name="name">
        {(field) => <NameField field={field} />}
      </form.Field>
    </CollectionFormLayout>
  );
};

export const MoveCollectionForm = ({
  collections,
  current,
  onClose,
}: ExistingCollectionProps) => {
  const defaultValues: CollectionInputs["move"] = {
    id: current.id,
    parentId: current.parentId,
  };
  const { form, isSubmitting, error, submit } = useCollectionWriteForm({
    defaultValues,
    schema: moveCollectionInput,
    mutationOptions: rpcQuery.collections.move.mutationOptions(),
    onClose,
  });
  return (
    <CollectionFormLayout
      title="Move"
      submitLabel="Move"
      path={collectionPath(collections, current)}
      error={error}
      isSubmitting={isSubmitting}
      onSubmit={submit}
      onClose={onClose}
    >
      <form.Field name="parentId">
        {(field) => (
          <CollectionSelectField
            label="Destination Collection"
            field={field}
            collections={collections}
            options={moveDestinations(collections, current)}
          />
        )}
      </form.Field>
    </CollectionFormLayout>
  );
};
