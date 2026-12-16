import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { containsNodeType } from "@/features/items/content/serialization";
import { formatOrigin, stanceLabels } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";

import { ExternalContentLink } from "./content/detail-content";
import { MaturityControl } from "./maturity-control";
import { ValidityControl } from "./validity-control";

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

// Autosave can complete multiple times within the same second.
const updatedDateFormat = new Intl.DateTimeFormat("en", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  fractionalSecondDigits: 3,
  timeZone: "UTC",
});

const Property = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="space-y-1">
    <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
    <dd className="wrap-anywhere whitespace-pre-wrap">{children}</dd>
  </div>
);

const Sources = ({ sources }: { sources: ItemDetail["sources"] }) => (
  <div className="space-y-3">
    <h2 className="text-lg font-semibold">Source</h2>
    {sources.length === 0 && (
      <p className="text-sm text-muted-foreground">No Source recorded.</p>
    )}
    {sources.map((source, index) => (
      <dl key={index} className="space-y-3 rounded-md border p-3">
        {source.url !== null && (
          <Property label="URL">
            <ExternalContentLink url={source.url} />
          </Property>
        )}
        {source.project !== undefined && (
          <Property label="Project">{source.project}</Property>
        )}
        {source.commit !== undefined && (
          <Property label="Commit">{source.commit}</Property>
        )}
        {source.document !== undefined && (
          <Property label="Document">{source.document}</Property>
        )}
        {source.metadata.title !== undefined && (
          <Property label="Source title">{source.metadata.title}</Property>
        )}
        {source.metadata.description !== undefined && (
          <Property label="Source description">
            {source.metadata.description}
          </Property>
        )}
        {source.metadata.site !== undefined && (
          <Property label="Site">{source.metadata.site}</Property>
        )}
      </dl>
    ))}
  </div>
);

const UsageAndScope = ({
  usage,
  scope,
  compatibility,
  skill,
}: Pick<ItemDetail, "usage" | "scope" | "compatibility" | "skill">) => (
  <>
    {usage !== null && (
      <Property label={skill ? "Usage conditions" : "Usage"}>{usage}</Property>
    )}
    {skill?.version !== undefined && (
      <Property label="Version">{skill.version}</Property>
    )}
    {scope !== null && <Property label="Scope">{scope}</Property>}
    {compatibility !== null && (
      <Property label="Compatibility">{compatibility}</Property>
    )}
  </>
);

const StanceDetails = ({
  stance,
  scope,
}: Pick<ItemDetail, "stance" | "scope">) => (
  <section aria-label="Stance">
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Stance</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          {stance === "unspecified" ? (
            <span className="text-subtle-foreground">
              {stanceLabels[stance]}
            </span>
          ) : (
            <Badge
              className={stance === "rule" ? "border-foreground font-bold" : ""}
            >
              {stanceLabels[stance]}
            </Badge>
          )}
        </div>
        {stance === "rule" && (
          <dl>
            <Property label="Rule scope">
              {scope !== null && scope.trim() !== ""
                ? scope
                : "No scope recorded."}
            </Property>
          </dl>
        )}
      </CardContent>
    </Card>
  </section>
);

const visibleProperties = (detail: ItemDetail) => {
  const isReusablePart =
    detail.itemType === "Reusable Part" || Boolean(detail.skill);
  const showSources =
    detail.sources.length > 0 &&
    (isReusablePart ||
      containsNodeType(detail.content.doc, "image", "linkBlock"));
  const usageScope = detail.stance === "rule" ? null : detail.scope;
  const usage = detail.usage ?? detail.skill?.usage ?? null;
  const showUsage =
    (usage !== null ||
      detail.skill?.version !== undefined ||
      usageScope !== null ||
      detail.compatibility !== null) &&
    (isReusablePart ||
      containsNodeType(detail.content.doc, "codeBlock", "file"));
  return { showSources, showUsage, usageScope, usage };
};

export const DetailProperties = ({
  detail,
  refreshing = false,
}: {
  detail: ItemDetail;
  refreshing?: boolean;
}) => {
  const { showSources, showUsage, usageScope, usage } =
    visibleProperties(detail);
  return (
    <>
      <StanceDetails stance={detail.stance} scope={detail.scope} />
      <MaturityControl
        key={detail.id}
        detail={detail}
        refreshing={refreshing}
      />
      <ValidityControl detail={detail} refreshing={refreshing} />
      {(showSources || showUsage) && (
        <section aria-label="Relevant properties">
          <Card>
            <CardContent className="space-y-4">
              {showSources && <Sources sources={detail.sources} />}
              {showUsage && (
                <dl className="space-y-3">
                  <UsageAndScope
                    usage={usage}
                    skill={detail.skill}
                    scope={usageScope}
                    compatibility={detail.compatibility}
                  />
                </dl>
              )}
            </CardContent>
          </Card>
        </section>
      )}
      <Collapsible render={<Card className="gap-0 overflow-visible py-0" />}>
        <CollapsibleTrigger
          render={
            <Button
              variant="ghost"
              className="w-full justify-between rounded-md px-4 py-5 font-medium aria-expanded:rounded-b-none"
            />
          }
        >
          Other properties
          <ChevronDownIcon aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <section
            aria-label="Other properties"
            className="space-y-5 border-t p-4"
          >
            {!showSources && <Sources sources={detail.sources} />}
            <dl className="space-y-4">
              <Property label="Personal notes">
                {detail.notes || "No personal notes recorded."}
              </Property>
              {detail.agentDescription !== null && (
                <Property label="Agent / AI explanation">
                  {detail.agentDescriptionOrigin !== null && (
                    <p className="text-sm text-muted-foreground">
                      Origin: {formatOrigin(detail.agentDescriptionOrigin)}
                    </p>
                  )}
                  <p>{detail.agentDescription}</p>
                </Property>
              )}
              {detail.agentObservation !== null && (
                <Property label="Agent technical observation">
                  {detail.agentObservationOrigin !== null && (
                    <p className="text-sm text-muted-foreground">
                      Origin: {formatOrigin(detail.agentObservationOrigin)}
                    </p>
                  )}
                  <p>{detail.agentObservation}</p>
                </Property>
              )}
              {!showUsage && (
                <UsageAndScope
                  usage={detail.usage}
                  scope={usageScope}
                  compatibility={detail.compatibility}
                />
              )}
              {detail.tags.length > 0 && (
                <Property label="Tags">
                  {detail.tags
                    .map((tag) =>
                      detail.agentContributions?.tags.includes(tag) === true
                        ? `${tag} · ${formatOrigin(detail.agentContributions.origin)}`
                        : tag
                    )
                    .join(", ")}
                </Property>
              )}
              <Property label="Origin">
                <p>{formatOrigin(detail.origin)}</p>
                {detail.createdByConnectionId !== null && (
                  <p className="text-xs text-muted-foreground">
                    Agent connection ID {detail.createdByConnectionId}
                  </p>
                )}
              </Property>
              <Property label="Created">
                <time dateTime={detail.createdAt}>
                  {dateFormat.format(new Date(detail.createdAt))} UTC
                </time>
              </Property>
              <Property label="Updated">
                <time dateTime={detail.updatedAt}>
                  {updatedDateFormat.format(new Date(detail.updatedAt))} UTC
                </time>
              </Property>
            </dl>
          </section>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
};
