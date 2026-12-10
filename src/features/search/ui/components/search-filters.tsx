import { noop, useQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useId } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { collectionPath } from "@/features/collections/public";
import {
  formatOrigin,
  itemTypes,
  stanceLabels,
  validityLabels,
} from "@/features/items/schemas";
import { searchInput } from "@/features/search/schemas";
import type { SearchInput } from "@/features/search/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const Filter = ({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled: boolean;
}) => (
  <label className="min-w-0 space-y-1 text-sm text-muted-foreground">
    <span>{label}</span>
    <NativeSelect
      className="w-full"
      value={value}
      disabled={disabled}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    >
      {options.map((option) => (
        <NativeSelectOption key={option.value} value={option.value}>
          {option.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  </label>
);

const options = (all: string, labels: Record<string, string>) => [
  { value: "", label: all },
  ...Object.entries(labels).map(([value, label]) => ({ value, label })),
];

const validityOptions = (input: SearchInput) =>
  options(
    input.includeDeprecated
      ? "All Validity values"
      : "All current Validity values",
    {
      unspecified: validityLabels.unspecified,
      verified: validityLabels.verified,
      "needs-reverification": validityLabels["needs-reverification"],
      ...(input.includeDeprecated || input.validity === "deprecated"
        ? { deprecated: validityLabels.deprecated }
        : {}),
    }
  );

export const SearchFilters = ({
  input,
  update,
  onClear,
}: {
  input: SearchInput;
  update: (patch: Partial<SearchInput>) => void;
  onClear: () => void;
}) => {
  const hydrated = useHydrated();
  const id = useId();
  const collections = useQuery(rpcQuery.collections.list.queryOptions());
  const origins = useQuery(rpcQuery.search.origins.queryOptions());
  const originLabels = Object.fromEntries(
    (origins.data ?? [])
      .filter((value) => value !== "user")
      .map((value) => [value, formatOrigin(value)])
  );

  const collectionOptions = [
    { value: "", label: "Library" },
    ...(collections.data ?? []).map((entry) => ({
      value: entry.id,
      label: collectionPath(collections.data ?? [], entry),
    })),
  ];
  if (
    input.collectionId !== undefined &&
    !collectionOptions.some(({ value }) => value === input.collectionId)
  ) {
    collectionOptions.push({
      value: input.collectionId,
      label: "Collection unavailable",
    });
  }
  return (
    <>
      {collections.isError && (
        <RetryAlert
          message="Unable to load Collections."
          onRetry={() => {
            collections.refetch().catch(noop);
          }}
        />
      )}
      {origins.isError && (
        <RetryAlert
          message="Unable to load Origins."
          onRetry={() => {
            origins.refetch().catch(noop);
          }}
        />
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Filter
          label="Collection"
          value={input.collectionId ?? ""}
          options={collectionOptions}
          disabled={!hydrated || collections.isPending}
          onChange={(value) => {
            update({
              collectionId: value === "" ? undefined : value,
              directOnly: false,
            });
          }}
        />
        <Filter
          label="Collection scope"
          value={input.directOnly ? "direct" : "subtree"}
          options={[
            { value: "subtree", label: "Include subcollections" },
            { value: "direct", label: "Direct members only" },
          ]}
          disabled={!hydrated || input.collectionId === undefined}
          onChange={(value) => {
            update({ directOnly: value === "direct" });
          }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Filter
          label="Item type"
          value={input.itemType ?? ""}
          options={options(
            "All types",
            Object.fromEntries(itemTypes.map((type) => [type, type]))
          )}
          disabled={!hydrated}
          onChange={(value) => {
            update({
              itemType: searchInput.shape.itemType.parse(
                value === "" ? undefined : value
              ),
            });
          }}
        />
        <Filter
          label="Origin"
          value={input.origin ?? ""}
          options={options("All Origins", {
            user: "User",
            agent: "Agent connection",
            ai: "AI service",
            ...originLabels,
            ...(input.origin !== undefined && input.origin.includes(":")
              ? { [input.origin]: originLabels[input.origin] ?? input.origin }
              : {}),
          })}
          disabled={!hydrated}
          onChange={(value) => {
            update({
              origin: searchInput.shape.origin.parse(
                value === "" ? undefined : value
              ),
            });
          }}
        />
        <Filter
          label="Maturity"
          value={input.maturity ?? ""}
          options={options("All Maturity values", {
            raw: "Raw",
            reviewed: "Reviewed",
          })}
          disabled={!hydrated}
          onChange={(value) => {
            update({
              maturity: searchInput.shape.maturity.parse(
                value === "" ? undefined : value
              ),
            });
          }}
        />
        <Filter
          label="Validity"
          value={input.validity ?? ""}
          options={validityOptions(input)}
          disabled={!hydrated}
          onChange={(value) => {
            update({
              validity: searchInput.shape.validity.parse(
                value === "" ? undefined : value
              ),
            });
          }}
        />
        <Filter
          label="Stance"
          value={input.stance ?? ""}
          options={options("All Stances", stanceLabels)}
          disabled={!hydrated}
          onChange={(value) => {
            update({
              stance: searchInput.shape.stance.parse(
                value === "" ? undefined : value
              ),
            });
          }}
        />
        <div className="flex flex-wrap items-end gap-2">
          <Button
            variant="ghost"
            disabled={!hydrated}
            onClick={() => {
              onClear();
            }}
          >
            Clear filters
          </Button>
        </div>
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">History</legend>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${id}-archived`}
              checked={input.includeArchived}
              disabled={!hydrated}
              onCheckedChange={(checked) => {
                update({ includeArchived: checked });
              }}
            />
            <Label htmlFor={`${id}-archived`}>Include archived</Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${id}-deprecated`}
              checked={input.includeDeprecated}
              disabled={!hydrated}
              onCheckedChange={(checked) => {
                update({
                  includeDeprecated: checked,
                  validity:
                    !checked && input.validity === "deprecated"
                      ? undefined
                      : input.validity,
                });
              }}
            />
            <Label htmlFor={`${id}-deprecated`}>Include deprecated</Label>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Trash is always excluded.
        </p>
      </fieldset>
    </>
  );
};
