import { Check, Minus, RotateCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { validityLabels } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { ValidityDialog } from "@/features/items/ui/forms/validity-dialog";
import { evidenceFields } from "@/features/items/ui/verification-fields";

const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "UTC",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const ValidityBadge = ({ validity }: { validity: ItemDetail["validity"] }) => (
  <Badge
    className={
      validity === "unspecified" ? "text-subtle-foreground" : undefined
    }
  >
    {validity === "verified" && (
      <Check aria-hidden="true" className="text-success" />
    )}
    {validity === "needs-reverification" && (
      <RotateCw aria-hidden="true" className="text-warning" />
    )}
    {validity === "deprecated" && (
      <Minus aria-hidden="true" className="text-subtle-foreground" />
    )}
    <span
      className={
        validity === "deprecated"
          ? "text-muted-foreground line-through"
          : undefined
      }
    >
      {validityLabels[validity]}
    </span>
  </Badge>
);

const EvidenceDetails = ({
  evidence,
}: {
  evidence: NonNullable<ItemDetail["verification"]>;
}) => (
  <dl className="space-y-3">
    {evidenceFields.map(({ name, label }) => (
      <div key={name} className="space-y-1">
        <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
        <dd className="wrap-anywhere whitespace-pre-wrap">
          {name === "date" ? (
            <time className="font-mono" dateTime={evidence.date}>
              {dateFormat.format(new Date(evidence.date))}
            </time>
          ) : (
            evidence[name] || "Not recorded"
          )}
        </dd>
      </div>
    ))}
    <div className="space-y-1">
      <dt className="text-sm font-medium text-muted-foreground">Origin</dt>
      <dd className="wrap-anywhere">
        {evidence.origin === "user" ? "User" : evidence.origin}
      </dd>
    </div>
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
            <ValidityBadge validity={detail.validity} />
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
          <section aria-label="Current verification" className="space-y-3">
            <h3 className="font-medium">Current verification</h3>
            <EvidenceDetails evidence={detail.verification} />
          </section>
        )}
        {detail.verificationHistory.length > 0 && (
          <section
            aria-label="Verification history"
            className="space-y-3 border-t pt-3"
          >
            <h3 className="font-medium">Verification history</h3>
            <p className="text-sm text-muted-foreground">
              Previous verification evidence does not verify the current
              Content.
            </p>
            {detail.verificationHistory.map((evidence) => (
              <div
                key={evidence.revision}
                className="space-y-3 rounded-md border p-3"
              >
                <p className="text-sm text-muted-foreground">
                  Retired{" "}
                  <time className="font-mono" dateTime={evidence.retiredAt}>
                    {dateFormat.format(new Date(evidence.retiredAt))}
                  </time>
                </p>
                <EvidenceDetails evidence={evidence} />
              </div>
            ))}
          </section>
        )}
      </CardContent>
    </Card>
  </section>
);
