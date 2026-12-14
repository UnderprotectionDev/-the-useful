import { useQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { NotebookPen, Pencil } from "lucide-react";
import { useId, useRef, useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { guidanceFields } from "@/features/collections/schemas";
import type { CollectionGuidance } from "@/features/collections/schemas";
import { CollectionGuidanceForm } from "@/features/collections/ui/forms/collection-guidance-form";
import { rpcQuery } from "@/lib/orpc/query";

const GuidanceRead = ({ data }: { data: CollectionGuidance }) => (
  <dl className="space-y-4">
    {guidanceFields.map(({ name, label }) => (
      <div key={name} className="space-y-1">
        <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
        <dd className="text-sm wrap-anywhere whitespace-pre-wrap">
          {data[name] === "" ? (
            <span className="text-muted-foreground">Not set</span>
          ) : (
            data[name]
          )}
        </dd>
      </div>
    ))}
  </dl>
);

export const CollectionGuidanceSection = ({ id }: { id: string }) => {
  const headingId = useId();
  const hydrated = useHydrated();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState<CollectionGuidance | null>(null);
  const { data, isPending, isError, refetch } = useQuery(
    rpcQuery.collections.getGuidance.queryOptions({ input: { id } })
  );
  return (
    <section aria-labelledby={headingId} className="min-w-0">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2
              id={headingId}
              ref={headingRef}
              tabIndex={-1}
              className="flex items-center gap-2 font-semibold"
            >
              <NotebookPen
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
              Collection guidance
            </h2>
          </CardTitle>
          {!editing && data && (
            <CardAction>
              <Button
                variant="outline"
                size="sm"
                disabled={!hydrated}
                onClick={() => {
                  setEditing(data);
                }}
              >
                <Pencil aria-hidden="true" />
                Edit
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {data?.origin && (
            <dl>
              <div className="space-y-1">
                <dt className="text-xs font-medium text-muted-foreground">
                  Origin
                </dt>
                <dd className="text-sm wrap-anywhere">
                  <p>{data.origin.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Agent connection ID {data.origin.connectionId}
                  </p>
                </dd>
              </div>
            </dl>
          )}
          {editing && (
            <CollectionGuidanceForm
              id={id}
              guidance={editing}
              onClose={() => {
                setEditing(null);
                headingRef.current?.focus();
              }}
            />
          )}
          {!editing && data && <GuidanceRead data={data} />}
          {isPending && <output>Loading guidance…</output>}
          {!editing && isError && (
            <RetryAlert
              message="Unable to load guidance."
              onRetry={() => {
                void refetch();
              }}
            />
          )}
        </CardContent>
      </Card>
    </section>
  );
};
