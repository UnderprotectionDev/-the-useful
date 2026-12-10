import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { validityLabels } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { ValidityDialog } from "@/features/items/ui/forms/validity-dialog";

const EvidenceDetails = ({
  evidence,
}: {
  evidence: NonNullable<ItemDetail["verification"]>;
}) => (
  <dl className="space-y-3">
    {(
      [
        ["Verification scope", evidence.scope],
        ["Version", evidence.version],
        ["Conditions", evidence.conditions],
        ["Verification date", evidence.date],
        ["Verification notes", evidence.notes],
        ["Origin", evidence.origin === "user" ? "User" : evidence.origin],
      ] as const
    ).map(([label, value]) => (
      <div key={label} className="space-y-1">
        <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
        <dd className="wrap-anywhere whitespace-pre-wrap">
          {value === "" ? "Not recorded" : value}
        </dd>
      </div>
    ))}
  </dl>
);

export const ValidityControl = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => (
  <section aria-label="Validity">
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Validity</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span aria-live="polite">
            <Badge>{validityLabels[detail.validity]}</Badge>
          </span>
          {detail.lifecycle !== "trashed" && (
            <ValidityDialog detail={detail} refreshing={refreshing} />
          )}
        </div>
        {detail.verification === null ? (
          <p className="text-sm text-muted-foreground">
            No current verification recorded.
          </p>
        ) : (
          <EvidenceDetails evidence={detail.verification} />
        )}
      </CardContent>
    </Card>
  </section>
);
