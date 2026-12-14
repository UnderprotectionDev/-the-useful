import { z } from "zod";

export const connectionNameMaxLength = 80;

export const connectionName = (name: string | null) =>
  name ?? "Unnamed connection";

const connectionPermissions = z.object({
  read: z.boolean(),
  create: z.boolean(),
});

export const createConnectionInput = connectionPermissions.extend({
  name: z
    .string()
    .trim()
    .min(1, "Enter a connection name")
    .max(connectionNameMaxLength),
});

export const updateConnectionInput = connectionPermissions.extend({
  id: z.string().min(1),
});

export const revokeConnectionInput = updateConnectionInput.pick({ id: true });

export type ConnectionPermissions = z.infer<typeof connectionPermissions>;
export type AgentConnection = ConnectionPermissions & {
  id: string;
  name: string;
};
