import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import type { CollectionSummary } from "@/features/collections/schemas";
import { rpc } from "@/lib/orpc/client";
import { rpcQuery } from "@/lib/orpc/query";

import { collectionPath } from "./collection-tree";

type Action = "create" | "rename" | "move";
const submitLabels = { create: "Create", rename: "Save", move: "Move" };
const formTitle = (action: Action, current?: CollectionSummary) => {
  if (action === "create") {
    return current ? "New Collection" : "New Space";
  }
  return action === "rename" ? "Rename" : "Move";
};
const formError = (error: unknown) => {
  if (
    error instanceof ORPCError &&
    (error.code === "CONFLICT" ||
      error.code === "BAD_REQUEST" ||
      error.code === "NOT_FOUND")
  ) {
    return error.message;
  }
  return "Unable to save. Try again.";
};
export const CollectionForm = ({
  action,
  collections,
  current,
  onClose,
}: {
  action: Action;
  collections: CollectionSummary[];
  current?: CollectionSummary;
  onClose: () => void;
}) => {
  const id = useId();
  const hydrated = useHydrated();
  const client = useQueryClient();
  const [name, setName] = useState(
    action === "rename" ? (current?.name ?? "") : ""
  );
  const [parentId, setParentId] = useState(
    action === "move" ? (current?.parentId ?? "") : (current?.id ?? "")
  );
  const mutation = useMutation({
    mutationFn: async () => {
      if (action === "create") {
        return await rpc.collections.create({
          name,
          parentId: parentId || null,
        });
      }
      if (!current) {
        throw new Error("Collection required");
      }
      if (action === "rename") {
        return await rpc.collections.rename({ id: current.id, name });
      }
      return await rpc.collections.move({
        id: current.id,
        parentId: parentId || null,
      });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: rpcQuery.collections.key() });
      onClose();
    },
  });
  const title = formTitle(action, current);
  return (
    <form
      aria-label={title}
      className="max-w-md space-y-4 rounded-lg border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate();
      }}
    >
      <h2 className="font-semibold">{title}</h2>
      {current && (
        <p className="text-sm text-muted-foreground">
          {collectionPath(collections, current)}
        </p>
      )}
      {action !== "move" && (
        <div className="space-y-1">
          <label className="block text-sm font-medium" htmlFor={`${id}-name`}>
            Name
          </label>
          <input
            id={`${id}-name`}
            required
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
            className="w-full rounded-md border bg-background p-2"
          />
        </div>
      )}
      {action === "create" && (
        <p className="text-sm">
          Parent:{" "}
          {current ? collectionPath(collections, current) : "Library (root)"}
        </p>
      )}
      {action === "move" && (
        <div className="space-y-1">
          <label htmlFor={`${id}-parent`} className="block text-sm font-medium">
            Destination Collection
          </label>
          <select
            id={`${id}-parent`}
            value={parentId}
            onChange={(event) => {
              setParentId(event.target.value);
            }}
            className="w-full rounded-md border bg-background p-2"
          >
            <option value="">Library (root)</option>
            {collections.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {collectionPath(collections, entry)}
              </option>
            ))}
          </select>
        </div>
      )}
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {formError(mutation.error)}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={!hydrated || mutation.isPending}>
          {submitLabels[action]}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={mutation.isPending}
          onClick={onClose}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
};
