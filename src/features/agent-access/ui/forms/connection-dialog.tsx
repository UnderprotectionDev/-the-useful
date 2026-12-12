import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  connectionNameMaxLength,
  createConnectionInput,
} from "@/features/agent-access/schemas";
import type { AgentConnection } from "@/features/agent-access/schemas";
import { ConnectionSetup } from "@/features/agent-access/ui/components/connection-setup";
import { RevokeConnectionDialog } from "@/features/agent-access/ui/components/revoke-connection-dialog";
import { rpc } from "@/lib/orpc/client";
import { rpcQuery } from "@/lib/orpc/query";

const PermissionField = ({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled: boolean;
}) => {
  const id = useId();
  return (
    <div className="flex items-start gap-3 rounded-md border p-3">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-describedby={`${id}-description`}
      />
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-description`} className="text-sm text-muted-foreground">
          {description}
        </p>
      </div>
    </div>
  );
};

export const ConnectionDialog = ({
  connection,
}: {
  connection?: AgentConnection;
}) => {
  const hydrated = useHydrated();
  const client = useQueryClient();
  const nameId = useId();
  const [open, setOpen] = useState(false);
  // One-time secret lives only in this open dialog, never in Query's cache.
  const [setup, setSetup] = useState<{
    connectionId: string;
    credential: string;
    endpoint: string;
  }>();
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
        setSetup({
          connectionId: created.connection.id,
          credential: created.credential,
          endpoint: created.endpoint,
        });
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
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync(value);
    },
  });
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const name = connection ? "Manage permissions" : "New connection";
  const submitLabel = connection ? "Save" : "Create connection";
  const pendingLabel = connection ? "Saving…" : "Creating…";
  return (
    <Dialog
      open={open}
      onOpenChange={(next, details) => {
        if (isSubmitting) {
          details.cancel();
          return;
        }
        if (next) {
          form.reset(defaultValues);
          mutation.reset();
        } else {
          setSetup(undefined);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant={connection ? "outline" : "default"}
            disabled={!hydrated}
          />
        }
      >
        {name}
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        {setup ? (
          <>
            <DialogHeader>
              <DialogTitle>Setup instructions</DialogTitle>
              <DialogDescription>
                Your Agent connection is ready to configure.
              </DialogDescription>
            </DialogHeader>
            <ConnectionSetup {...setup} />
            <DialogFooter>
              <DialogClose
                render={<Button type="button" disabled={isSubmitting} />}
              >
                Done
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{name}</DialogTitle>
              <DialogDescription>
                {connection
                  ? connection.name
                  : "Create a separate connection for each client, then choose its permissions."}
              </DialogDescription>
            </DialogHeader>
            <form
              className="space-y-4"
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
              {!connection && (
                <form.Field name="name">
                  {(field) => {
                    const error = field.state.meta.errors[0]?.message;
                    return (
                      <div className="space-y-1">
                        <Label htmlFor={nameId}>Name</Label>
                        <Input
                          id={nameId}
                          value={field.state.value}
                          onChange={(event) => {
                            field.handleChange(event.target.value);
                          }}
                          onBlur={field.handleBlur}
                          placeholder="Codex or Claude Code"
                          maxLength={connectionNameMaxLength}
                          required
                          disabled={isSubmitting}
                          aria-invalid={error !== undefined}
                        />
                        {error !== undefined && (
                          <p role="alert" className="text-sm">
                            {error}
                          </p>
                        )}
                      </div>
                    );
                  }}
                </form.Field>
              )}
              <form.Field name="read">
                {(field) => (
                  <PermissionField
                    label="Read"
                    description="Allow discovery and reading when requested."
                    checked={field.state.value}
                    onChange={field.handleChange}
                    disabled={isSubmitting}
                  />
                )}
              </form.Field>
              <form.Field name="create">
                {(field) => (
                  <PermissionField
                    label="Create"
                    description="Allow contributions within the agent write boundary when requested."
                    checked={field.state.value}
                    onChange={field.handleChange}
                    disabled={isSubmitting}
                  />
                )}
              </form.Field>
              {mutation.isError && (
                <p role="alert" className="text-sm">
                  Unable to save the connection. Try again.
                </p>
              )}
              <DialogFooter>
                {connection && (
                  <RevokeConnectionDialog
                    connection={connection}
                    disabled={isSubmitting}
                  />
                )}
                <DialogClose
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSubmitting}
                    />
                  }
                >
                  Cancel
                </DialogClose>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? pendingLabel : submitLabel}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
