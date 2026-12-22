import { getSessionCookie } from "better-auth/cookies";

import { getAuth } from "@/lib/auth/auth.server";

type OwnerAccess =
  | { status: "anonymous" | "expired" | "denied" }
  | { status: "owner"; owner: { id: string } };

export const getOwnerAccess = async (
  headers: Headers
): Promise<OwnerAccess> => {
  const configured = getAuth();
  if (!configured) {
    return { status: "anonymous" };
  }
  if (getSessionCookie(headers) === null) {
    return { status: "anonymous" };
  }
  // Read together so a request waits for the database once.
  const [session, ownerBound] = await Promise.all([
    configured.auth.api.getSession({ headers }),
    configured.isOwner(configured.ownerId),
  ]);
  if (!session) {
    return { status: "expired" };
  }
  if (session.user.id !== configured.ownerId || !ownerBound) {
    return { status: "denied" };
  }
  return { status: "owner", owner: { id: session.user.id } };
};

export const getOwner = async (headers: Headers) => {
  const access = await getOwnerAccess(headers);
  return access.status === "owner" ? access.owner : null;
};
