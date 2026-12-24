import { ORPCError } from "@orpc/client";

const hasCode = (error: unknown, code: string) =>
  error instanceof ORPCError && error.code === code;

export const isNotFound = (error: unknown) => hasCode(error, "NOT_FOUND");

// The session ended while a form was open. Its edits stay on the page.
export const isSignedOut = (error: unknown) => hasCode(error, "UNAUTHORIZED");

export const signInAgain = "Sign in again in another tab, then retry.";
