import { useHydrated } from "@tanstack/react-router";
import { useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/client";

const GoogleMark = () => (
  <span
    aria-hidden="true"
    className="flex size-6 shrink-0 items-center justify-center rounded-xs bg-white"
  >
    <img alt="" className="size-4" src="/account/google.svg" />
  </span>
);

export const GoogleSignIn = () => {
  const hydrated = useHydrated();
  const [status, setStatus] = useState<"idle" | "pending" | "failed">("idle");
  const pending = status === "pending";

  const signIn = async () => {
    setStatus("pending");
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
        errorCallbackURL: "/login?reason=denied",
      });
      setStatus(result.error ? "failed" : "idle");
    } catch {
      setStatus("failed");
    }
  };

  return (
    <>
      {status === "failed" && (
        <Alert variant="destructive">Sign in unavailable. Try again.</Alert>
      )}
      <Button
        aria-busy={pending}
        className="h-12 w-full gap-2.5 text-body leading-5 font-bold"
        disabled={!hydrated || pending}
        focusableWhenDisabled={pending}
        onClick={() => {
          void signIn();
        }}
        size="lg"
      >
        {pending ? <Spinner aria-hidden="true" /> : <GoogleMark />}
        {pending ? "Signing in…" : "Sign in with Google"}
      </Button>
    </>
  );
};
