import { useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

export const LibraryView = () => {
  const [failed, setFailed] = useState(false);
  const signOut = async () => {
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setFailed(true);
        return;
      }
      window.location.assign("/login");
    } catch {
      setFailed(true);
    }
  };
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold">Library</h1>
      <p>Your private Library is ready.</p>
      <Button
        onClick={() => {
          void signOut();
        }}
      >
        Sign out
      </Button>
      {failed && <p role="alert">Unable to sign out. Try again.</p>}
    </section>
  );
};
