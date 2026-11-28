import { getAuth } from "@/lib/auth/auth.server";

export const getOwner = async (headers: Headers) => {
  const configured = getAuth();
  if (!configured) {
    return null;
  }
  const session = await configured.auth.api.getSession({ headers });
  if (!session || !(await configured.isOwner(session.user.id))) {
    return null;
  }
  return { id: session.user.id };
};
