import { useHydrated, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { ItemDetail } from "@/features/items/schemas";
import { captureDefaults } from "@/features/items/ui/forms/capture-draft";
import type { CaptureDefaults } from "@/features/items/ui/forms/capture-draft";
import { QuickCaptureForm } from "@/features/items/ui/forms/quick-capture-form";

export const DeriveItemDialog = ({
  source,
  refreshing,
}: {
  source: Pick<ItemDetail, "id" | "title">;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<CaptureDefaults | null>(null);
  return (
    <>
      <Button
        variant="outline"
        className="w-full"
        disabled={!hydrated || refreshing}
        onClick={() => {
          const defaults = captureDefaults("");
          setDraft({
            ...defaults,
            metadata: { ...defaults.metadata, itemType: "Recipe" },
          });
        }}
      >
        Derive Item
      </Button>
      {draft && (
        <QuickCaptureForm
          defaults={draft}
          derivedFrom={source}
          onClose={() => {
            setDraft(null);
          }}
          onSaved={({ id: itemId }) => {
            setDraft(null);
            void navigate({ to: "/items/$itemId", params: { itemId } });
          }}
        />
      )}
    </>
  );
};
