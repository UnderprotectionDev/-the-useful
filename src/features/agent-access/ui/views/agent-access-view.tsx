import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Cable } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { RetryAlert } from "@/components/layout/retry-alert";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemTitle,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import type { AgentConnection } from "@/features/agent-access/schemas";
import { AgentUsageGuide } from "@/features/agent-access/ui/components/agent-usage-guide";
import { RevokeConnectionDialog } from "@/features/agent-access/ui/components/revoke-connection-dialog";
import { ConnectionDialog } from "@/features/agent-access/ui/forms/connection-dialog";
import { rpcQuery } from "@/lib/orpc/query";

const Heading = ({ ready = false }: { ready?: boolean }) => (
  <PageHeader
    icon={Cable}
    title="Agent connections"
    description="Manage separate connections for Codex and Claude Code."
    actions={
      ready ? (
        <div className="flex flex-wrap gap-2">
          <AgentUsageGuide />
          <ConnectionDialog />
        </div>
      ) : undefined
    }
  />
);

const ConnectionList = ({
  connections,
}: {
  connections: AgentConnection[];
}) => {
  if (connections.length === 0) {
    return (
      <Empty className="min-h-64 border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Cable aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>No Agent connections</EmptyTitle>
          <EmptyDescription>
            Create a connection to grant a client its own independent Read and
            Create permissions.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <ul
      className="divide-y rounded-md border bg-card"
      aria-label="Agent connections"
    >
      {connections.map((connection) => (
        <Item
          key={connection.id}
          render={<li />}
          className="rounded-none border-0 p-4"
        >
          <ItemContent className="min-w-0">
            <ItemTitle className="text-base wrap-anywhere">
              {connection.name}
            </ItemTitle>
            <div className="flex flex-wrap gap-2">
              <Badge variant={connection.read ? "default" : "secondary"}>
                Read {connection.read ? "allowed" : "disabled"}
              </Badge>
              <Badge variant={connection.create ? "default" : "secondary"}>
                Create {connection.create ? "allowed" : "disabled"}
              </Badge>
            </div>
          </ItemContent>
          <ItemActions>
            <ConnectionDialog connection={connection} />
            <RevokeConnectionDialog connection={connection} label="Revoke" />
          </ItemActions>
        </Item>
      ))}
    </ul>
  );
};

export const AgentAccessView = () => {
  const {
    data: connections,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(rpcQuery.agentAccess.list.queryOptions());
  return (
    <section className="space-y-6">
      <Heading ready />
      {isRefetchError ? (
        <RetryAlert
          message="Unable to refresh Agent connections."
          pending={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : (
        <ConnectionList connections={connections} />
      )}
    </section>
  );
};

export const AgentAccessLoading = () => (
  <section className="space-y-6">
    <Heading />
    <output className="sr-only">Loading Agent connections…</output>
    <Skeleton className="h-24 w-full" />
  </section>
);

export const AgentAccessError = () => {
  const router = useRouter();
  return (
    <section className="space-y-6">
      <Heading />
      <RetryAlert
        message="Unable to load Agent connections."
        onRetry={() => {
          void router.invalidate();
        }}
      />
    </section>
  );
};
