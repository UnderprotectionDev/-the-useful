import { useHydrated, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { ItemDetail } from "@/features/items/schemas";
import { captureDefaults } from "@/features/items/ui/forms/capture-draft";
import type { CaptureDefaults } from "@/features/items/ui/forms/capture-draft";
import { QuickCaptureForm } from "@/features/items/ui/forms/quick-capture-form";

const recipeDefaults = (): CaptureDefaults => {
  const defaults = captureDefaults("");
  return {
    ...defaults,
    metadata: { ...defaults.metadata, itemType: "Recipe" },
  };
};

export const DeriveItemDialog = ({
  source,
  refreshing,
}: {
  source: Pick<ItemDetail, "id" | "title">;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        className="w-full"
        disabled={!hydrated || refreshing}
        onClick={() => {
          setOpen(true);
        }}
      >
        Derive Item
      </Button>
      {open && (
        <QuickCaptureForm
          defaults={recipeDefaults()}
          derivedFrom={source}
          onClose={() => {
            setOpen(false);
          }}
          onSaved={({ id: itemId }) => {
            setOpen(false);
            void navigate({ to: "/items/$itemId", params: { itemId } });
          }}
        />
      )}
    </>
  );
};
