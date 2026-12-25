import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useRouter } from "@tanstack/react-router";
import { createContext, use, useMemo } from "react";
import type { CSSProperties, ReactNode } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AgentConnection } from "@/features/agent-access/schemas";
import { AgentMark } from "@/features/agent-access/ui/components/agent-mark";
import { PermissionBadge } from "@/features/agent-access/ui/components/permission-badge";
import { permissionCopy } from "@/features/agent-access/ui/components/permission-copy";
import { RevokeConnectionDialog } from "@/features/agent-access/ui/components/revoke-connection-dialog";
import {
  ConnectionDialog,
  NewConnectionTrigger,
} from "@/features/agent-access/ui/forms/connection-dialog";
import { createNewConnectionHandle } from "@/features/agent-access/ui/forms/new-connection-handle";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

const Page = ({ children }: { children: ReactNode }) => (
  <section data-page="flush" className="pt-14 pr-5 pb-12 pl-7">
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-10">
      {children}
    </div>
  </section>
);

const Heading = ({ actions }: { actions?: ReactNode }) => (
  <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
    <h1 tabIndex={-1} className="text-h1 font-semibold outline-none">
      Agent connections
    </h1>
    {actions}
  </header>
);

const GuideLink = () => (
  <Link
    to="/agent-access/guide"
    className={cn(
      buttonVariants({ variant: "ghost" }),
      "px-0 hover:bg-transparent hover:underline"
    )}
  >
    Agent usage guide
  </Link>
);

const permissionRows = [
  { key: "read", ...permissionCopy.read },
  { key: "create", ...permissionCopy.create },
] as const;

const connectionColumns = (
  count: number
): CSSProperties & { "--connections": number } => ({ "--connections": count });

// Paper 14.1: one column per connection, one row per permission.
const ConnectionsTable = ({
  connections,
}: {
  connections: AgentConnection[];
}) => (
  <div className="overflow-hidden rounded-md border border-border bg-card">
    <Table
      aria-label="Agent connections"
      // The outer border takes 2px of the 1040px reading width.
      className="min-w-[calc(446px+var(--connections)*296px)] table-fixed text-body-sm max-sm:min-w-[calc(130px+var(--connections)*144px)]"
      style={connectionColumns(connections.length)}
    >
      <colgroup>
        <col />
        {connections.map(({ id }) => (
          <col key={id} className="w-[296px] max-sm:w-36" />
        ))}
      </colgroup>
      <TableHeader>
        <TableRow className="h-auto hover:bg-transparent">
          <TableHead className="h-auto px-5! pt-[72px] pb-5 align-top text-title font-semibold whitespace-normal text-foreground max-sm:px-3!">
            Permissions
          </TableHead>
          {connections.map((connection) => (
            <TableHead
              key={connection.id}
              scope="col"
              className="h-auto px-5! pt-4 pb-5 align-top whitespace-normal text-foreground max-sm:px-3!"
            >
              <span className="flex flex-col items-center gap-2">
                <span className="flex size-12 items-center justify-center">
                  <AgentMark name={connection.name} className="size-10" />
                </span>
                <span className="text-center font-mono text-title font-semibold wrap-anywhere">
                  {connection.name}
                </span>
              </span>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody className="[&_tr:last-child]:border-b">
        {permissionRows.map(({ key, label, description }) => (
          <TableRow key={key} className="h-auto align-top hover:bg-transparent">
            <TableHead
              scope="row"
              className="h-auto px-5! py-5 align-top whitespace-normal max-sm:px-3!"
            >
              <span className="flex flex-col gap-1">
                <span className="text-body font-semibold text-foreground">
                  {label}
                </span>
                <span className="max-w-[320px] text-body-sm font-normal text-muted-foreground">
                  {description}
                </span>
              </span>
            </TableHead>
            {connections.map((connection) => (
              <TableCell
                key={connection.id}
                className="px-5! py-5 text-center align-middle max-sm:px-3!"
              >
                <PermissionBadge allowed={connection[key]} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
      <TableFooter className="border-t-0">
        <TableRow className="h-auto border-0 hover:bg-transparent">
          <TableCell />
          {connections.map((connection) => (
            <TableCell key={connection.id} className="px-5! py-5 max-sm:px-3!">
              <span className="flex flex-wrap items-center justify-center gap-2">
                <ConnectionDialog
                  connection={connection}
                  others={connections.filter(({ id }) => id !== connection.id)}
                />
                <RevokeConnectionDialog
                  connection={connection}
                  others={connections.filter(({ id }) => id !== connection.id)}
                  label="Revoke"
                  size="sm"
                />
              </span>
            </TableCell>
          ))}
        </TableRow>
      </TableFooter>
    </Table>
  </div>
);

// More connections than the table has room for, or a narrow screen: one card
// each, with the same permissions and actions.
const ConnectionCards = ({
  connections,
  className,
}: {
  connections: AgentConnection[];
  className?: string;
}) => (
  <ul
    aria-label="Agent connections"
    className={cn("grid gap-4 lg:grid-cols-2", className)}
  >
    {connections.map((connection) => {
      const others = connections.filter(({ id }) => id !== connection.id);
      return (
        <li
          key={connection.id}
          aria-label={connection.name}
          className="flex min-w-0 flex-col gap-5 rounded-md border border-border bg-card p-5"
        >
          <h2 className="flex items-center gap-3 font-mono text-title font-semibold">
            <AgentMark name={connection.name} className="size-8 shrink-0" />
            <span className="min-w-0 wrap-anywhere">{connection.name}</span>
          </h2>
          <dl className="flex flex-1 flex-col gap-4">
            {permissionRows.map(({ key, label, description }) => (
              <div key={key} className="flex items-start justify-between gap-4">
                <dt className="flex min-w-0 flex-col gap-1">
                  <span className="text-body font-semibold">{label}</span>
                  <span className="text-body-sm text-muted-foreground">
                    {description}
                  </span>
                </dt>
                <dd className="shrink-0">
                  <PermissionBadge allowed={connection[key]} />
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2">
            <ConnectionDialog connection={connection} others={others} />
            <RevokeConnectionDialog
              connection={connection}
              others={others}
              label="Revoke"
              size="sm"
            />
          </div>
        </li>
      );
    })}
  </ul>
);

// The table fits two connections beside the permission descriptions.
const tableLimit = 2;

const NoConnections = ({
  newConnection,
}: {
  newConnection: ReturnType<typeof createNewConnectionHandle>;
}) => (
  <Empty className="min-h-90 rounded-md border border-dashed border-border bg-card">
    <EmptyHeader className="max-w-96 gap-2">
      <EmptyTitle>No Agent connections</EmptyTitle>
      <EmptyDescription className="text-body-sm text-muted-foreground">
        Create a connection to grant a client its own independent Read and
        Create permissions.
      </EmptyDescription>
    </EmptyHeader>
    <EmptyContent className="pt-2">
      <NewConnectionTrigger handle={newConnection} />
    </EmptyContent>
  </Empty>
);

const NewConnectionContext = createContext<ReturnType<
  typeof createNewConnectionHandle
> | null>(null);

export const AgentAccessLayout = () => {
  const handle = useMemo(() => createNewConnectionHandle(), []);
  const guideOpen = useLocation({
    select: (location) => location.pathname === "/agent-access/guide",
  });
  return (
    <NewConnectionContext value={handle}>
      <Outlet />
      <ConnectionDialog handle={handle} suspended={guideOpen} />
    </NewConnectionContext>
  );
};

export const AgentAccessView = () => {
  const {
    data: connections,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(rpcQuery.agentAccess.list.queryOptions());
  const empty = connections.length === 0;
  const newConnection = use(NewConnectionContext);
  if (newConnection === null) {
    throw new Error("Agent connections requires its route layout");
  }
  return (
    <Page>
      <Heading
        actions={
          <div className="flex flex-wrap items-center gap-7">
            <GuideLink />
            {!empty && (
              <NewConnectionTrigger handle={newConnection} outlineWhenOpen />
            )}
          </div>
        }
      />
      {isRefetchError && (
        <RetryAlert
          message="Unable to refresh Agent connections."
          pending={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      )}
      {!isRefetchError &&
        (empty ? (
          <NoConnections newConnection={newConnection} />
        ) : (
          <>
            {connections.length <= tableLimit && (
              <div className="max-lg:hidden">
                <ConnectionsTable connections={connections} />
              </div>
            )}
            <ConnectionCards
              connections={connections}
              className={
                connections.length <= tableLimit ? "lg:hidden" : undefined
              }
            />
          </>
        ))}
    </Page>
  );
};

export const AgentAccessLoading = () => (
  <Page>
    <Heading />
    <output className="sr-only">Loading Agent connections…</output>
    <Skeleton className="h-[412px] w-full rounded-md" />
  </Page>
);

export const AgentAccessError = () => {
  const router = useRouter();
  return (
    <Page>
      <Heading />
      <RetryAlert
        message="Unable to load Agent connections."
        onRetry={() => {
          void router.invalidate();
        }}
      />
    </Page>
  );
};
