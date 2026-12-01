import { useHydrated, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useDropzone } from "react-dropzone";

import { Button } from "@/components/ui/button";
import { toast, Toaster } from "@/components/ui/toast";
import {
  captureDefaults,
  captureDropzoneOptions,
  hasActiveDialog,
  isEditing,
} from "@/features/items/ui/forms/capture-draft";
import type { CaptureDefaults } from "@/features/items/ui/forms/capture-draft";
import { QuickCaptureForm } from "@/features/items/ui/forms/quick-capture-form";

export const CaptureBoundary = ({
  collectionId,
  children,
}: {
  collectionId?: string;
  children: ReactNode;
}) => {
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<CaptureDefaults | null>(null);
  const dropzone = useDropzone({
    ...captureDropzoneOptions,
    noPaste: true,
    disabled: Boolean(draft),
    onDrop: (files, rejections, event) => {
      if (isEditing(event.target) || isEditing(document.activeElement)) {
        return;
      }
      if (files.length > 0 && !rejections.length) {
        const next = captureDefaults(files, collectionId);
        setDraft((current) => current ?? next);
      } else if (rejections.length > 0) {
        toast.add({
          title: "Unable to capture files",
          description: [
            ...new Set(
              rejections.flatMap(({ errors }) =>
                errors.map(({ message }) => message)
              )
            ),
          ].join(" "),
          type: "error",
        });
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
      const files = [...clipboard.files];
      const text = clipboard.getData("text/plain");
      if (files.length > 0 || text.trim()) {
        event.preventDefault();
        const next = captureDefaults(
          files.length > 0 ? files : text,
          collectionId
        );
        setDraft((current) => current ?? next);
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
            Paste content or drop files anywhere here to capture.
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
          onSaved={({ id: itemId, title }) => {
            setDraft(null);
            toast.add({
              title: "Item saved",
              description: title,
              type: "success",
              actionProps: {
                children: "Open Item",
                "aria-label": `Open Item: ${title}`,
                onClick: () => {
                  void navigate({ to: "/items/$itemId", params: { itemId } });
                },
              },
            });
          }}
        />
      )}
    </Toaster>
  );
};
