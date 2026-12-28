import { ORPCError } from "@orpc/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { Inbox, Plus } from "lucide-react";
import { useRef, useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { runFromNotice } from "@/components/layout/route-focus";
import { toast } from "@/components/ui/toast";
import type { MembershipReference } from "@/features/collections/schemas";
import { spaceColor } from "@/features/collections/space-color";
import { CreateCollectionForm } from "@/features/collections/ui/forms/collection-form";
import { rpcQuery } from "@/lib/orpc/query";
import { useInvalidateLibrary } from "@/lib/orpc/use-invalidate-library";

import { MembershipPicker } from "./membership-picker";

// Missing Item or Collection errors carry a user-facing message.
const membershipError = (error: unknown, fallback: string) =>
  error instanceof ORPCError && error.code === "NOT_FOUND"
    ? error.message
    : fallback;

// "Design / Patterns / Pricing": Space in its colour, the Collection itself
// in bold (Paper 06.1 membership rows).
const MembershipPath = ({ path }: { path: string }) => {
  const segments = path.split(" / ");
  const space = segments[0] ?? "";
  const name = segments.length > 1 ? segments.at(-1) : undefined;
  const middle = segments.slice(1, -1);
  return (
    <span className="min-w-0 flex-1 font-mono text-body-sm/[18px] wrap-anywhere text-muted-foreground">
      <span style={{ color: spaceColor(space) }}>{space}</span>
      {middle.map((segment, index) => (
        // Path segments repeat names; their position is their identity.
        // oxlint-disable-next-line react/no-array-index-key
        <span key={index}> / {segment}</span>
      ))}
      {name !== undefined && (
        <>
          {" / "}
          <span className="font-semibold text-foreground">{name}</span>
        </>
      )}
    </span>
  );
};

// Used by the Membership panel and Item action menu.
export const useRemoveMembership = (memberships: MembershipReference[]) => {
  const invalidate = useInvalidateLibrary();
  const restore = useMutation(
    rpcQuery.collections.addMembership.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: (error) => {
        toast.add({
          title: membershipError(
            error,
            "Unable to restore Membership. Try again."
          ),
          type: "error",
        });
      },
    })
  );
  return useMutation(
    rpcQuery.collections.removeMembership.mutationOptions({
      onSuccess: async ({ removed: changed, ...membership }) => {
        await invalidate();
        const removed = memberships.find(
          (entry) => entry.collectionId === membership.collectionId
        );
        const name = removed?.path.split(" / ").at(-1) ?? "Collection";
        const left = memberships.length - 1;
        const toastId = toast.add({
          title: `Removed from ${name}`,
          description:
            left === 0
              ? "This Item is now in Inbox. Its Content and relationships are unchanged."
              : `Still in ${left} Collection${left === 1 ? "" : "s"}. Its Content is unchanged.`,
          type: "success",
          ...(changed && {
            actionProps: {
              children: "Undo",
              "aria-label": `Undo removal from ${name}`,
              onClick: ({ currentTarget }) => {
                runFromNotice(currentTarget, async () => {
                  await restore.mutateAsync(membership);
                });
                toast.close(toastId);
              },
            },
          }),
        });
      },
    })
  );
};

// The Organize tab's Memberships (Paper 06.1): every Collection path with
// Remove, Inbox when there is none, and Add to Collection.
export const MembershipPanel = ({
  itemId,
  memberships,
  refreshing,
}: {
  itemId: string;
  memberships: MembershipReference[];
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const invalidate = useInvalidateLibrary();
  const collections = useQuery(rpcQuery.collections.list.queryOptions());
  const add = useMutation(
    rpcQuery.collections.addMembership.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: (error) => {
        toast.add({
          title: membershipError(error, "Unable to add Membership. Try again."),
          type: "error",
        });
      },
    })
  );
  const remove = useRemoveMembership(memberships);
  const count = memberships.length;
  // Listed by path, so each Space's Collections sit together.
  // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
  const sorted = [...memberships].sort((a, b) => a.path.localeCompare(b.path));
  const busy = !hydrated || refreshing || remove.isPending;
  const addTo = async (collectionId: string) =>
    await add.mutateAsync({ itemId, collectionId }).catch(() => {
      // The error toast reports it; the popover stays open.
    });
  const [creating, setCreating] = useState(false);
  const pickerTrigger = useRef<HTMLButtonElement>(null);
  const firstMembership = collections.data?.find(
    ({ id }) => id === memberships[0]?.collectionId
  );
  return (
    <section
      aria-label="Membership"
      className="flex flex-col gap-0.5 border-b border-divider px-5 py-4"
    >
      <h3 className="pb-1.5 text-caption tracking-caption text-subtle-foreground">
        In {count} Collection{count === 1 ? "" : "s"}
      </h3>
      {count > 0 ? (
        <ul className="flex flex-col">
          {sorted.map(({ collectionId, path }) => (
            <li
              key={collectionId}
              className="group/membership flex min-h-8 items-start gap-2.5 py-[7px]"
            >
              <span
                aria-hidden="true"
                style={{
                  backgroundColor: spaceColor(path.split(" / ")[0] ?? ""),
                }}
                className="relative top-[5px] size-2 shrink-0 rounded-[2px]"
              />
              <Link
                to="/collections/$collectionId"
                params={{ collectionId }}
                className="flex min-w-0 flex-1 rounded-xs hover:underline focus-visible:focus-ring"
              >
                <MembershipPath path={path} />
              </Link>
              <button
                type="button"
                aria-label={`Remove from Collection: ${path}`}
                disabled={busy}
                className="-my-0.5 h-[22px] w-14 shrink-0 rounded-xs text-right text-body-sm/[18px] text-subtle-foreground hover:text-foreground focus-visible:focus-ring disabled:opacity-(--opacity-disabled)"
                onClick={() => {
                  remove.mutate({ itemId, collectionId });
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col gap-1.5 pt-2 pb-3">
          <p className="flex items-center gap-2 text-body font-semibold">
            <Inbox
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            In Inbox
          </p>
          <p className="text-body-sm text-muted-foreground">
            This Item has no Collection memberships. Add it to a Collection to
            organize it.
          </p>
        </div>
      )}
      {remove.isError && (
        <p role="alert" className="text-body-sm text-foreground">
          {membershipError(
            remove.error,
            "Unable to remove Membership. Try again."
          )}
        </p>
      )}
      {collections.isError ? (
        <RetryAlert
          message="Unable to load Collections."
          pending={collections.isFetching}
          onRetry={() => {
            void collections.refetch();
          }}
        />
      ) : (
        <MembershipPicker
          collections={collections.data ?? []}
          memberIds={memberships.map(({ collectionId }) => collectionId)}
          disabled={busy || collections.data === undefined}
          trigger={
            <>
              <Plus aria-hidden="true" />
              Add to Collection
            </>
          }
          onAdd={addTo}
          triggerRef={pickerTrigger}
          onCreateNew={() => {
            setCreating(true);
          }}
        />
      )}
      {creating && collections.data && (
        <CreateCollectionForm
          collections={collections.data}
          current={firstMembership}
          returnFocus={pickerTrigger}
          onCreated={async ({ id }) => await addTo(id)}
          onClose={() => {
            setCreating(false);
          }}
        />
      )}
    </section>
  );
};
