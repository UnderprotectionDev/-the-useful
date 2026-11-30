import { useQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { CollectionGuidance as Guidance } from "@/features/collections/schemas";
import { CollectionGuidanceForm } from "@/features/collections/ui/forms/collection-guidance-form";
import { rpcQuery } from "@/lib/orpc/query";

const GuidanceRead = ({
  data,
  onEdit,
}: {
  data: Guidance;
  onEdit: () => void;
}) => {
  const hydrated = useHydrated();
  return (
    <>
      <dl className="space-y-3">
        {[
          { label: "Purpose", value: data.purpose },
          { label: "Description", value: data.description },
          { label: "Notes", value: data.notes },
        ].map(({ label, value }) => (
          <div key={label} className="space-y-1">
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="break-words whitespace-pre-wrap">
              {value === "" ? (
                <span className="text-muted-foreground">Not set</span>
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <Button variant="outline" disabled={!hydrated} onClick={onEdit}>
        Edit
      </Button>
    </>
  );
};

export const CollectionGuidance = ({ id }: { id: string }) => {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState<Guidance | null>(null);
  const { data, isPending, isError, refetch } = useQuery(
    rpcQuery.collections.getGuidance.queryOptions({ input: { id } })
  );
  return (
    <section
      aria-labelledby={headingId}
      className="space-y-4 rounded-lg border p-4"
    >
      <h2
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
        className="font-semibold"
      >
        Collection guidance
      </h2>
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
      {!editing && data && (
        <GuidanceRead
          data={data}
          onEdit={() => {
            setEditing(data);
          }}
        />
      )}
      {isPending && <output>Loading guidance…</output>}
      {!editing && isError && (
        <>
          <p role="alert">Unable to load guidance.</p>
          <Button
            variant="outline"
            onClick={() => {
              void refetch();
            }}
          >
            Retry
          </Button>
        </>
      )}
    </section>
  );
};
