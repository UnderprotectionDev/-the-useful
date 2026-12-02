import { Link } from "@tanstack/react-router";
import { Link2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
              className="size-4 shrink-0 text-primary"
            />
            Relationships
          </h2>
        </CardTitle>
        <CardAction>
          <Badge variant="outline" className="tabular-nums" aria-live="polite">
            {relationships.length}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {relationships.length === 0 ? (
          <p className="text-sm text-muted-foreground">No Relationships yet.</p>
        ) : (
          <ul className="space-y-2">
            {relationships.map(
              ({ sourceItemId, targetItemId, type, otherItem }) => (
                <li
                  key={`${sourceItemId}:${targetItemId}:${type}`}
                  className="space-y-1 rounded-lg border bg-muted/20 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary">{type}</Badge>
                    <span>
                      {itemId === sourceItemId ? "Outgoing" : "Incoming"}
                    </span>
                  </div>
                  <Link
                    to="/items/$itemId"
                    params={{ itemId: otherItem.id }}
                    className="block rounded-sm text-sm font-medium wrap-anywhere text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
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
