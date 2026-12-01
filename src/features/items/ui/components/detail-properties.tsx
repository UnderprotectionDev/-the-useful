import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import type { ItemDetail } from "@/features/items/schemas";

import { ExternalContentLink } from "./content/detail-content";

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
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

export const DetailProperties = ({ detail }: { detail: ItemDetail }) => (
  <Collapsible className="rounded-lg border">
    <CollapsibleTrigger
      render={
        <Button variant="ghost" className="w-full justify-between px-4 py-5" />
      }
    >
      Other properties
      <ChevronDownIcon aria-hidden="true" />
    </CollapsibleTrigger>
    <CollapsibleContent>
      <section aria-label="Other properties" className="space-y-5 border-t p-4">
        <h2 className="text-lg font-semibold">Source</h2>
        {detail.sources.length === 0 && (
          <p className="text-sm text-muted-foreground">No Source recorded.</p>
        )}
        {detail.sources.map((source, index) => (
          <dl key={index} className="space-y-3 rounded-lg border p-3">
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
        <dl className="space-y-4">
          <Property label="Membership">
            {detail.membershipPaths.length > 0 ? (
              <ul className="space-y-1">
                {detail.membershipPaths.map((path, index) => (
                  <li key={index}>{path}</li>
                ))}
              </ul>
            ) : (
              "No Collection Membership"
            )}
          </Property>
          <Property label="Personal notes">
            {detail.notes || "No personal notes recorded."}
          </Property>
          {detail.agentDescription !== null && (
            <Property label="Agent / AI explanation">
              {detail.agentDescriptionOrigin !== null && (
                <p className="text-sm text-muted-foreground">
                  Origin: {detail.agentDescriptionOrigin}
                </p>
              )}
              <p>{detail.agentDescription}</p>
            </Property>
          )}
          {detail.usage !== null && (
            <Property label="Usage">{detail.usage}</Property>
          )}
          {detail.scope !== null && (
            <Property label="Scope">{detail.scope}</Property>
          )}
          <Property label="Origin">
            {detail.origin === "user" ? "User" : detail.origin}
          </Property>
          <Property label="Created">
            <time dateTime={detail.createdAt}>
              {dateFormat.format(new Date(detail.createdAt))} UTC
            </time>
          </Property>
          <Property label="Updated">
            <time dateTime={detail.updatedAt}>
              {dateFormat.format(new Date(detail.updatedAt))} UTC
            </time>
          </Property>
        </dl>
      </section>
    </CollapsibleContent>
  </Collapsible>
);
