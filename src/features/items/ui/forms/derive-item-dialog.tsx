import { useHydrated, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { ItemDetail } from "@/features/items/schemas";
import { captureDefaults } from "@/features/items/ui/forms/capture-draft";
import type { CaptureDefaults } from "@/features/items/ui/forms/capture-draft";
import {
  captureIntent,
  QuickCaptureForm,
} from "@/features/items/ui/forms/lazy-quick-capture-form";

const deriveDefaults = (): CaptureDefaults => {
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
  source: ItemDetail;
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
        {...captureIntent}
        onClick={() => {
          setOpen(true);
        }}
      >
        Derive Item
      </Button>
      {open && (
        <QuickCaptureForm
          open
          defaults={deriveDefaults()}
          derivedFrom={source}
          onClose={() => {
            setOpen(false);
          }}
          onCancel={() => {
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
