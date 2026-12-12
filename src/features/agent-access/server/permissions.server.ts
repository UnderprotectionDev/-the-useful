import { z } from "zod";

import type { ConnectionPermissions } from "@/features/agent-access/schemas";

export const toKeyPermissions = ({ read, create }: ConnectionPermissions) => ({
  library: [...(read ? ["read"] : []), ...(create ? ["create"] : [])],
});

const keyPermissions = z.object({
  library: z.array(z.enum(["read", "create"])),
});

export const fromKeyPermissions = (
  permissions: unknown
): ConnectionPermissions => {
  const parsed = keyPermissions.safeParse(permissions);
  return {
    read: parsed.success && parsed.data.library.includes("read"),
    create: parsed.success && parsed.data.library.includes("create"),
  };
};
