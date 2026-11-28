import { useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

export const SignInView = ({ reason }: { reason?: "denied" | "expired" }) => {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const signIn = async () => {
    setPending(true);
    setFailed(false);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
        errorCallbackURL: "/login?reason=denied",
      });
      if (result.error) {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    }
    setPending(false);
  };
  return (
    <section className="mx-auto max-w-sm space-y-6">
      <h1 className="text-3xl font-semibold">The Useful Parts</h1>
      <p>Your private Library.</p>
      {reason === "denied" && <p role="alert">Access denied.</p>}
      {reason === "expired" && (
        <p role="alert">Session expired. Sign in again.</p>
      )}
      {failed && <p role="alert">Sign in unavailable. Try again.</p>}
      <Button
        disabled={pending}
        onClick={() => {
          void signIn();
        }}
        size="lg"
      >
        Sign in with Google
      </Button>
    </section>
  );
};
