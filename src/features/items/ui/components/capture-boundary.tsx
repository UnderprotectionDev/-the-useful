import { useHydrated, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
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

const captureLayouts = {
  inline: {
    root: "min-h-[70vh] space-y-4",
    bar: "flex flex-wrap items-center gap-3",
    button: "transition-colors",
    buttonSize: "default",
    buttonIcon: false,
    hint: "text-sm text-muted-foreground",
  },
  toolbar: {
    root: "min-h-[70vh] space-y-6",
    bar: "grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 border-b pb-4 sm:flex",
    button: "col-start-2 row-start-1 sm:order-last",
    buttonSize: "lg",
    buttonIcon: true,
    hint: "col-span-2 row-start-2 text-xs text-muted-foreground sm:ml-auto",
  },
} as const;

export const CaptureBoundary = ({
  collectionId,
  toolbar,
  children,
}: {
  collectionId?: string;
  toolbar?: ReactNode;
  children: ReactNode;
}) => {
  const hydrated = useHydrated();
  const layout = captureLayouts[toolbar === undefined ? "inline" : "toolbar"];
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
          className: layout.root,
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
        <div className={layout.bar}>
          {toolbar}
          <Button
            className={layout.button}
            size={layout.buttonSize}
            disabled={!hydrated}
            onClick={() => {
              setDraft(captureDefaults("", collectionId));
            }}
          >
            {layout.buttonIcon && <Plus aria-hidden="true" />}
            New Item
          </Button>
          <span className={layout.hint}>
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
