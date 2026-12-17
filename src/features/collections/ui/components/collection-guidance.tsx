import { useQuery } from "@tanstack/react-query";
import { Plug } from "lucide-react";
import { useRef, useState } from "react";
import type { RefObject } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { formatCollectionDate } from "@/features/collections/guidance-schemas";
import type { CollectionGuidanceDetail } from "@/features/collections/guidance-schemas";
import { guidanceFields } from "@/features/collections/schemas";
import {
  CollectionSheet,
  CollectionSheetBody,
  CollectionSheetFooter,
} from "@/features/collections/ui/components/collection-sheet";
import { GuidanceReferenceCard } from "@/features/collections/ui/components/guidance-reference-card";
import { CollectionGuidanceForm } from "@/features/collections/ui/forms/collection-guidance-form";
import { DetailContent } from "@/features/items/public";
import { rpcQuery } from "@/lib/orpc/query";

const GuidanceRead = ({ data }: { data: CollectionGuidanceDetail }) => (
  <dl className="space-y-6">
    {guidanceFields
      .filter(
        ({ name }) =>
          data[name] !== "" || (name === "notes" && data.noteItems.length > 0)
      )
      .map(({ name, label }) => (
        <div
          key={name}
          className={
            name === "notes"
              ? "space-y-2 border-t border-divider pt-4"
              : "space-y-2"
          }
        >
          <dt className="text-label text-muted-foreground">{label}</dt>
          <dd
            className={
              name === "purpose"
                ? "text-[22px] leading-7 wrap-anywhere whitespace-pre-wrap"
                : "text-body leading-6 wrap-anywhere whitespace-pre-wrap"
            }
          >
            {name === "notes" && data.notesDocument ? (
              <DetailContent document={data.notesDocument} />
            ) : (
              data[name]
            )}
            {name === "notes" &&
              data.noteItems.map((entry) => (
                <GuidanceReferenceCard key={entry.id} entry={entry} />
              ))}
          </dd>
        </div>
      ))}
  </dl>
);

export const CollectionGuidanceSheet = ({
  id,
  name,
  path,
  onClose,
  returnFocus,
}: {
  id: string;
  name: string;
  path: string;
  onClose: () => void;
  returnFocus: RefObject<HTMLElement | null>;
}) => {
  const [editing, setEditing] = useState<CollectionGuidanceDetail | null>(null);
  const cancelEditRef = useRef<(() => void) | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const { data, isPending, isError, refetch } = useQuery(
    rpcQuery.collections.getGuidance.queryOptions({ input: { id } })
  );
  const empty =
    data !== undefined &&
    data.noteItems.length === 0 &&
    guidanceFields.every(({ name: field }) => data[field] === "");
  const date = data ? formatCollectionDate(data.createdAt) : undefined;
  const finishEditing = () => {
    setEditing(null);
    requestAnimationFrame(() => editButton.current?.focus());
  };
  return (
    <Sheet
      open
      onOpenChange={(open, details) => {
        if (open) {
          return;
        }
        if (editing) {
          details.cancel();
          cancelEditRef.current?.();
        } else {
          onClose();
        }
      }}
    >
      <CollectionSheet
        title="Collection guidance"
        path={path}
        finalFocus={returnFocus}
      >
        {editing ? (
          <CollectionGuidanceForm
            id={id}
            guidance={editing}
            onClose={finishEditing}
            cancelEditRef={cancelEditRef}
          />
        ) : (
          <>
            <CollectionSheetBody className="pt-3">
              {data?.origin && (
                <section className="space-y-2 border-b border-divider pb-5">
                  <h3 className="text-label text-muted-foreground">Origin</h3>
                  <div className="flex items-center gap-3">
                    <Plug
                      aria-hidden="true"
                      className="size-5 text-muted-foreground"
                    />
                    <div className="min-w-0 wrap-anywhere">
                      <p className="text-title font-semibold">
                        {data.origin.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Agent connection
                        {date !== undefined && (
                          <>
                            {" "}
                            · Created{" "}
                            <time dateTime={data.createdAt ?? undefined}>
                              {date}
                            </time>
                          </>
                        )}
                        <span className="sr-only">
                          Agent connection ID {data.origin.connectionId}
                        </span>
                      </p>
                    </div>
                  </div>
                </section>
              )}
              {empty && (
                <div className="space-y-1">
                  <h3 className="text-xl font-semibold">No guidance yet</h3>
                  <p className="text-body text-muted-foreground">
                    Add a purpose, description or notes to explain what belongs
                    in {name}.
                  </p>
                </div>
              )}
              {data && !empty && <GuidanceRead data={data} />}
              {data && !data.origin && date !== undefined && (
                <p className="text-xs text-muted-foreground">
                  Created by you on{" "}
                  <time dateTime={data.createdAt ?? undefined}>{date}</time>
                </p>
              )}
              {isPending && <output>Loading guidance…</output>}
              {isError && (
                <RetryAlert
                  message="Unable to load guidance."
                  onRetry={() => {
                    void refetch();
                  }}
                />
              )}
            </CollectionSheetBody>
            <CollectionSheetFooter>
              <SheetClose render={<Button size="lg" variant="outline" />}>
                Close
              </SheetClose>
              {data && (
                <Button
                  ref={editButton}
                  size="lg"
                  onClick={() => {
                    setEditing(data);
                  }}
                >
                  {empty ? "Add guidance" : "Edit guidance"}
                </Button>
              )}
            </CollectionSheetFooter>
          </>
        )}
      </CollectionSheet>
    </Sheet>
  );
};
