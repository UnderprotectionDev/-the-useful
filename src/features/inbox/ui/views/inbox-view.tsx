import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { rpcQuery } from "@/lib/orpc/query";

export const InboxView = () => {
  const { data: items } = useSuspenseQuery(rpcQuery.items.inbox.queryOptions());
  return (
    <section className="space-y-5">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">Inbox</h1>
        <p className="text-muted-foreground">
          Active Items without any Collection Memberships.
        </p>
      </header>
      {items.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>Inbox is empty</EmptyTitle>
            <EmptyDescription>
              Use New Item or paste content to save it without a Collection.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="divide-y rounded-lg border" aria-label="Inbox Items">
          {items.map(({ id, title, itemType, description }) => (
            <li key={id} className="min-w-0 space-y-2 p-4">
              <Link
                to="/items/$itemId"
                params={{ itemId: id }}
                className="block font-medium wrap-break-word underline-offset-4 hover:underline"
              >
                {title}
              </Link>
              {itemType !== null && <Badge variant="outline">{itemType}</Badge>}
              {description !== null && (
                <p className="line-clamp-3 text-sm wrap-break-word whitespace-pre-wrap text-muted-foreground">
                  {description}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export const InboxError = () => {
  const router = useRouter();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Unable to load Inbox</h1>
      <Button
        onClick={() => {
          void router.invalidate();
        }}
      >
        Retry
      </Button>
    </div>
  );
};
