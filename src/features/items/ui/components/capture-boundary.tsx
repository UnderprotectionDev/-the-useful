import { useHydrated } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useDropzone } from "react-dropzone";

import { Button } from "@/components/ui/button";
import { toast, Toaster } from "@/components/ui/toast";
import type { CaptureInput } from "@/features/items/schemas";
import { QuickCaptureForm } from "@/features/items/ui/forms/quick-capture-form";

import { captureDefaults, hasActiveDialog, isEditing } from "./capture-draft";

export const CaptureBoundary = ({
  collectionId,
  children,
}: {
  collectionId?: string;
  children: ReactNode;
}) => {
  const hydrated = useHydrated();
  const [draft, setDraft] = useState<CaptureInput | null>(null);
  const dropzone = useDropzone({
    multiple: false,
    noClick: true,
    noKeyboard: true,
    noPaste: true,
    disabled: Boolean(draft),
    onDrop: ([file], rejections, event) => {
      if (isEditing(event.target) || isEditing(document.activeElement)) {
        return;
      }
      if (file && !rejections.length) {
        setDraft((current) => current ?? captureDefaults(file, collectionId));
      } else if (rejections.length > 0) {
        toast.add({ title: "Drop a single file", type: "error" });
      }
    },
  });
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      if (
        draft ||
        event.defaultPrevented ||
        isEditing(event.target) ||
        isEditing(document.activeElement) ||
        hasActiveDialog()
      ) {
        return;
      }
      const clipboard = event.clipboardData;
      if (!clipboard) {
        return;
      }
      const file = clipboard.files.item(0);
      const text = clipboard.getData("text/plain");
      if (clipboard.files.length > 1) {
        event.preventDefault();
        toast.add({ title: "Paste a single file", type: "error" });
      } else if (file || text.trim()) {
        event.preventDefault();
        setDraft(
          (current) => current ?? captureDefaults(file ?? text, collectionId)
        );
      }
    };
    document.addEventListener("paste", paste);
    return () => {
      document.removeEventListener("paste", paste);
    };
  }, [collectionId, draft]);
  return (
    <Toaster>
      <div
        {...dropzone.getRootProps({
          className: "min-h-[70vh] space-y-4",
          onDrop: (event) => {
            if (
              isEditing(event.target) ||
              isEditing(document.activeElement) ||
              hasActiveDialog()
            ) {
              event.stopPropagation();
            }
          },
        })}
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button
            className="transition-colors"
            disabled={!hydrated}
            onClick={() => {
              setDraft(captureDefaults("", collectionId));
            }}
          >
            New Item
          </Button>
          <span className="text-sm text-muted-foreground">
            Paste content or drop a file anywhere here to capture.
          </span>
        </div>
        {children}
      </div>
      {draft && (
        <QuickCaptureForm
          defaults={draft}
          onClose={() => {
            setDraft(null);
          }}
          onSaved={() => {
            setDraft(null);
            toast.add({ title: "Item saved", type: "success" });
          }}
        />
      )}
    </Toaster>
  );
};
