import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { Plus, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useId, useRef, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  connectionNameMaxLength,
  createConnectionInput,
} from "@/features/agent-access/schemas";
import type {
  AgentConnection,
  ConnectionPermissions,
} from "@/features/agent-access/schemas";
import { AgentMark } from "@/features/agent-access/ui/components/agent-mark";
import { ConnectionSetup } from "@/features/agent-access/ui/components/connection-setup";
import type { SetupClient } from "@/features/agent-access/ui/components/connection-setup";
import { PermissionBadge } from "@/features/agent-access/ui/components/permission-badge";
import { permissionCopy } from "@/features/agent-access/ui/components/permission-copy";
import { RevokeConnectionDialog } from "@/features/agent-access/ui/components/revoke-connection-dialog";
import { focusFirstInvalid } from "@/lib/focus-invalid";
import { rpc } from "@/lib/orpc/client";
import { rpcQuery } from "@/lib/orpc/query";

import type { NewConnectionHandle } from "./new-connection-handle";

const helper = "text-body-sm text-muted-foreground";
const note = "pt-1 text-body-sm text-subtle-foreground";

const PermissionField = ({
  label,
  description,
  checked,
  onChange,
  disabled,
  children,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled: boolean;
  children?: ReactNode;
}) => {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <span className="flex pt-px">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={onChange}
          disabled={disabled}
          aria-describedby={`${id}-description`}
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <label htmlFor={id} className="w-fit text-label font-semibold">
          {label}
        </label>
        <div id={`${id}-description`} className="flex flex-col gap-1">
          <p className={helper}>{description}</p>
          {children}
        </div>
      </div>
    </div>
  );
};

// What saving changes for an existing connection (Paper 14.3).
const lostAccess = (
  name: string,
  saved: ConnectionPermissions,
  next: ConnectionPermissions
) => ({
  read:
    saved.read && !next.read
      ? `After you save, ${name} can’t open Collections, search the Library or read Items.`
      : undefined,
  create:
    saved.create && !next.create
      ? `After you save, ${name}${next.read ? " can read but" : ""} can’t add or fix Items or create sub‑Collections.`
      : undefined,
});

const NoPermissionNote = ({
  created,
  values,
}: {
  created: AgentConnection | undefined;
  values: ConnectionPermissions;
}) =>
  created === undefined &&
  !values.read &&
  !values.create && (
    <p className={note}>
      Without a permission this Agent can connect, but can’t read or add
      anything.
    </p>
  );

const DialogHeading = ({
  children,
  details,
}: {
  children: ReactNode;
  details?: ReactNode;
}) => (
  <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4">
    <div className="flex min-w-0 flex-col gap-2">
      <DialogTitle className="flex items-center gap-2 tracking-title">
        {children}
      </DialogTitle>
      {details}
    </div>
    <DialogClose
      render={
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-subtle-foreground"
        />
      }
    >
      <XIcon aria-hidden="true" />
      <span className="sr-only">Close</span>
    </DialogClose>
  </div>
);

interface CreatedConnection {
  connection: AgentConnection;
  credential: string;
  endpoint: string;
  copied: boolean;
}

// The credential cannot be shown again, so closing without it asks once.
const LoseCredentialDialog = ({
  open,
  onOpenChange,
  onClose,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClose: () => void;
}) => (
  <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent forceBackdrop>
      <AlertDialogHeader>
        <AlertDialogTitle>
          Close without copying the credential?
        </AlertDialogTitle>
        <AlertDialogDescription>
          It is shown only once. To get another, create a new connection.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Back to setup</AlertDialogCancel>
        <AlertDialogAction variant="destructive-solid" onClick={onClose}>
          Close anyway
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

// Paper 14.2 Setup instructions: shown once, right after creation.
const SetupStep = ({
  setup,
  selectedClient,
  onClientChange,
  onCredentialCopied,
  onDone,
}: {
  setup: CreatedConnection;
  selectedClient: SetupClient | undefined;
  onClientChange: (client: SetupClient) => void;
  onCredentialCopied: () => void;
  onDone: () => void;
}) => (
  <>
    <DialogHeading
      details={
        <div className="flex flex-wrap items-center gap-2">
          <span className={helper}>Connection created</span>
          <PermissionBadge label="Read" allowed={setup.connection.read} />
          <PermissionBadge label="Create" allowed={setup.connection.create} />
        </div>
      }
    >
      <AgentMark name={setup.connection.name} />
      <span className="min-w-0 wrap-anywhere">
        Set up {setup.connection.name}
      </span>
    </DialogHeading>
    <div className="px-5 pb-6">
      <ConnectionSetup
        connectionId={setup.connection.id}
        credential={setup.credential}
        endpoint={setup.endpoint}
        name={setup.connection.name}
        selectedClient={selectedClient}
        onClientChange={onClientChange}
        onCredentialCopied={onCredentialCopied}
      />
    </div>
    <div className="flex items-center justify-between gap-2 px-5 pb-5">
      <Link
        to="/agent-access/guide"
        className={buttonVariants({ variant: "ghost" })}
      >
        Agent usage guide
      </Link>
      <Button type="button" size="lg" onClick={onDone}>
        Done
      </Button>
    </div>
  </>
);

const FormFooter = ({
  connection,
  others,
  isSubmitting,
  unchanged,
}: {
  connection?: AgentConnection;
  others: AgentConnection[];
  isSubmitting: boolean;
  unchanged: boolean;
}) => {
  const submitLabel = connection ? "Save" : "Create connection";
  const pendingLabel = connection ? "Saving…" : "Creating…";
  return (
    <div className="flex flex-col gap-3 px-5 pb-5">
      {connection && (
        <p className={helper}>Saved changes apply on the next request.</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {connection && (
            <RevokeConnectionDialog
              connection={connection}
              others={others}
              disabled={isSubmitting}
            />
          )}
        </div>
        <div className="flex gap-2">
          <DialogClose
            render={
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={isSubmitting}
              />
            }
          >
            Cancel
          </DialogClose>
          <Button
            type="submit"
            size="lg"
            disabled={isSubmitting || unchanged}
            focusableWhenDisabled
          >
            {isSubmitting ? pendingLabel : submitLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};

// The server refuses a name another active connection already has.
const takenNameMessage = (error: unknown) =>
  error instanceof ORPCError && error.code === "CONFLICT"
    ? error.message
    : undefined;

const noConnections: AgentConnection[] = [];

export const NewConnectionTrigger = ({
  handle,
  outlineWhenOpen = false,
}: {
  handle: NewConnectionHandle;
  outlineWhenOpen?: boolean;
}) => {
  const hydrated = useHydrated();
  return (
    <DialogTrigger
      handle={handle}
      render={
        <Button
          size="lg"
          className={
            outlineWhenOpen
              ? "px-6 aria-expanded:bg-transparent aria-expanded:text-foreground aria-expanded:inset-ring-1 aria-expanded:inset-ring-input"
              : "px-6"
          }
          disabled={!hydrated}
        />
      }
    >
      <Plus aria-hidden="true" strokeWidth={2} /> New connection
    </DialogTrigger>
  );
};

export const ConnectionDialog = ({
  connection,
  others = noConnections,
  handle,
  suspended = false,
}: {
  connection?: AgentConnection;
  others?: AgentConnection[];
  /** Renders no trigger of its own; open it with NewConnectionTrigger. */
  handle?: NewConnectionHandle;
  suspended?: boolean;
}) => {
  const hydrated = useHydrated();
  const client = useQueryClient();
  const nameId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // The route layout keeps one-time setup in memory while the guide is open.
  const [setup, setSetup] = useState<CreatedConnection>();
  const [selectedClient, setSelectedClient] = useState<SetupClient>();
  const [confirming, setConfirming] = useState(false);
  const close = () => {
    setSetup(undefined);
    setSelectedClient(undefined);
    setConfirming(false);
    setOpen(false);
  };
  const defaultValues = {
    name: connection?.name ?? "",
    read: connection?.read ?? false,
    create: connection?.create ?? false,
  };
  const mutation = useMutation({
    mutationFn: async (values: typeof defaultValues) => {
      if (connection) {
        await rpc.agentAccess.update({
          id: connection.id,
          read: values.read,
          create: values.create,
        });
      } else {
        const created = await rpc.agentAccess.create(values);
        setSetup({ ...created, copied: false });
      }
    },
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: rpcQuery.agentAccess.list.key(),
      });
      if (connection) {
        setOpen(false);
      }
    },
  });
  const form = useForm({
    defaultValues,
    validators: { onSubmit: createConnectionInput },
    onSubmitInvalid: focusFirstInvalid,
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync(value);
    },
  });
  const nameTaken = takenNameMessage(mutation.error);
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const values = useSelector(form.store, (state) => state.values);
  // Save stays disabled until Read or Create differs from the saved pair.
  const unchanged =
    connection !== undefined &&
    values.read === connection.read &&
    values.create === connection.create;
  const lost = connection
    ? lostAccess(connection.name, connection, values)
    : { read: undefined, create: undefined };
  return (
    <Dialog
      handle={handle}
      open={open && !suspended}
      onOpenChange={(next, details) => {
        if (isSubmitting) {
          details.cancel();
          return;
        }
        if (next) {
          form.reset(defaultValues);
          mutation.reset();
          setOpen(true);
        } else if (setup?.copied === false) {
          details.cancel();
          setConfirming(true);
        } else {
          close();
        }
      }}
    >
      {connection !== undefined && (
        <DialogTrigger
          render={<Button variant="outline" size="sm" disabled={!hydrated} />}
        >
          Manage permissions
        </DialogTrigger>
      )}
      {!suspended && (
        <DialogContent
          showCloseButton={false}
          initialFocus={nameRef}
          className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 shadow-[inset_0_0_0_1px_var(--color-border-raised),0_16px_40px_rgb(0_0_0/0.4)] sm:max-w-[512px]"
        >
          {setup ? (
            <>
              <SetupStep
                setup={setup}
                selectedClient={selectedClient}
                onClientChange={setSelectedClient}
                onCredentialCopied={() => {
                  setSetup({ ...setup, copied: true });
                }}
                onDone={close}
              />
              <LoseCredentialDialog
                open={confirming}
                onOpenChange={setConfirming}
                onClose={close}
              />
            </>
          ) : (
            <>
              <DialogHeading>
                {connection ? (
                  <>
                    <AgentMark name={connection.name} />
                    <span className="min-w-0 wrap-anywhere">
                      {connection.name}
                    </span>
                  </>
                ) : (
                  "New connection"
                )}
              </DialogHeading>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!isSubmitting) {
                    void form.handleSubmit().catch(() => {
                      // Mutation failures are shown below without exposing credential data.
                    });
                  }
                }}
              >
                <div className="flex flex-col gap-6 px-5 pb-6">
                  {!connection && (
                    <form.Field name="name">
                      {(field) => {
                        const error =
                          field.state.meta.errors[0]?.message ?? nameTaken;
                        return (
                          <div className="flex flex-col gap-2">
                            <label
                              htmlFor={nameId}
                              className="w-fit text-label font-semibold"
                            >
                              Name
                            </label>
                            <Input
                              ref={nameRef}
                              id={nameId}
                              value={field.state.value}
                              onChange={(event) => {
                                field.handleChange(event.target.value);
                                mutation.reset();
                              }}
                              onBlur={field.handleBlur}
                              placeholder="Codex or Claude Code"
                              maxLength={connectionNameMaxLength}
                              required
                              disabled={isSubmitting}
                              aria-invalid={error !== undefined}
                              aria-describedby={`${nameId}-help`}
                            />
                            {error === undefined ? (
                              <p id={`${nameId}-help`} className={helper}>
                                Create a separate connection for each client.
                              </p>
                            ) : (
                              <p
                                id={`${nameId}-help`}
                                role="alert"
                                className="text-body-sm text-foreground"
                              >
                                {error}
                              </p>
                            )}
                          </div>
                        );
                      }}
                    </form.Field>
                  )}
                  <fieldset className="flex flex-col gap-3.5">
                    <legend className="flex flex-col gap-1 pb-3.5">
                      <span className="text-label font-semibold">
                        Manage permissions
                      </span>
                      <span className={helper}>
                        Choose either, both or neither.
                      </span>
                    </legend>
                    <form.Field name="read">
                      {(field) => (
                        <PermissionField
                          {...permissionCopy.read}
                          checked={field.state.value}
                          onChange={field.handleChange}
                          disabled={isSubmitting}
                        >
                          {lost.read !== undefined && (
                            <p className={note}>{lost.read}</p>
                          )}
                        </PermissionField>
                      )}
                    </form.Field>
                    <form.Field name="create">
                      {(field) => (
                        <PermissionField
                          {...permissionCopy.create}
                          checked={field.state.value}
                          onChange={field.handleChange}
                          disabled={isSubmitting}
                        >
                          {field.state.value ? (
                            <>
                              <p className={note}>{permissionCopy.approval}</p>
                              <p className={note}>
                                {permissionCopy.correction}
                              </p>
                            </>
                          ) : (
                            lost.create !== undefined && (
                              <p className={note}>{lost.create}</p>
                            )
                          )}
                        </PermissionField>
                      )}
                    </form.Field>
                    <NoPermissionNote created={connection} values={values} />
                  </fieldset>
                  <p className={`${helper} border-t border-divider pt-4`}>
                    {permissionCopy.exclusions}
                  </p>
                  {mutation.isError && nameTaken === undefined && (
                    <p role="alert" className="text-body-sm">
                      Unable to save the connection. Try again.
                    </p>
                  )}
                </div>
                <FormFooter
                  connection={connection}
                  others={others}
                  isSubmitting={isSubmitting}
                  unchanged={unchanged}
                />
              </form>
            </>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
};
