import { ORPCError } from "@orpc/client";

const hasCode = (error: unknown, code: string) =>
  error instanceof ORPCError && error.code === code;

export const isNotFound = (error: unknown) => hasCode(error, "NOT_FOUND");
export const isOutdated = (error: unknown) =>
  isNotFound(error) || hasCode(error, "CONFLICT");

// For reads of one record: a record that is gone stays gone, so say so at once.
export const retryUnlessGone = (count: number, error: unknown) =>
  count < 3 && !isNotFound(error);

// The session ended while a form was open. Its edits stay on the page.
export const isSignedOut = (error: unknown) => hasCode(error, "UNAUTHORIZED");

export const signInAgain = "Sign in again in another tab, then retry.";
