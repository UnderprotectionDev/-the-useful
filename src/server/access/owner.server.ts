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
  const session = await configured.auth.api.getSession({ headers });
  if (!session) {
    return {
      status: getSessionCookie(headers) === null ? "anonymous" : "expired",
    };
  }
  if (!(await configured.isOwner(session.user.id))) {
    return { status: "denied" };
  }
  return { status: "owner", owner: { id: session.user.id } };
};

export const getOwner = async (headers: Headers) => {
  const access = await getOwnerAccess(headers);
  return access.status === "owner" ? access.owner : null;
};
