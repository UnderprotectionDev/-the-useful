import { Link } from "@tanstack/react-router";
import { Link2 } from "lucide-react";

import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatOrigin } from "@/features/items/schemas";
import type { RelationshipReference } from "@/features/items/schemas";
import { AddRelationshipDialog } from "@/features/items/ui/forms/add-relationship-dialog";
import { DeriveItemDialog } from "@/features/items/ui/forms/derive-item-dialog";

export const RelationshipsPanel = ({
  itemId,
  itemTitle,
  relationships,
  refreshing,
}: {
  itemId: string;
  itemTitle: string;
  relationships: RelationshipReference[];
  refreshing: boolean;
}) => (
  <section aria-label="Relationships" className="min-w-0">
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="flex items-center gap-2 font-semibold">
            <Link2
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            Relationships
          </h2>
        </CardTitle>
        <CardAction>
          <span
            className="font-mono text-mono-sm text-subtle-foreground"
            aria-live="polite"
          >
            {relationships.length}
          </span>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {relationships.length === 0 ? (
          <p className="text-sm text-muted-foreground">No Relationships yet.</p>
        ) : (
          <ul className="space-y-2">
            {relationships.map(
              ({
                sourceItemId,
                targetItemId,
                type,
                otherItem,
                origin,
                createdByConnectionId,
              }) => (
                <li
                  key={`${sourceItemId}:${targetItemId}:${type}`}
                  className="space-y-1 rounded-md border bg-muted/20 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="text-label text-muted-foreground">
                      {type}
                    </span>
                    <span>
                      {itemId === sourceItemId ? "Outgoing" : "Incoming"}
                    </span>
                    {origin !== "user" && (
                      <span className="wrap-anywhere">
                        {formatOrigin(origin)}
                        {createdByConnectionId !== undefined &&
                          ` · Agent connection ID ${createdByConnectionId}`}
                      </span>
                    )}
                  </div>
                  <Link
                    to="/items/$itemId"
                    params={{ itemId: otherItem.id }}
                    className="block rounded-sm text-sm font-medium wrap-anywhere text-link underline-offset-4 hover:underline focus-visible:focus-ring"
                  >
                    {otherItem.title}
                  </Link>
                </li>
              )
            )}
          </ul>
        )}
        <AddRelationshipDialog itemId={itemId} refreshing={refreshing} />
        <DeriveItemDialog
          source={{ id: itemId, title: itemTitle }}
          refreshing={refreshing}
        />
      </CardContent>
    </Card>
  </section>
);
