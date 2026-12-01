import { Layers, LogOut } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { CollectionsView } from "@/features/collections/public";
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
      <PageHeader
        icon={Layers}
        title="Library"
        description="Explore your Spaces and organize your Collections."
        actions={
          <Button
            size="lg"
            variant="outline"
            onClick={() => {
              void signOut();
            }}
          >
            <LogOut aria-hidden="true" />
            Sign out
          </Button>
        }
      />
      {failed && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/25 bg-card p-3 text-sm text-destructive"
        >
          Unable to sign out. Try again.
        </p>
      )}
      <CollectionsView />
    </section>
  );
};
