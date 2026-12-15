import { useSuspenseQuery } from "@tanstack/react-query";
import { useHydrated, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useDropzone } from "react-dropzone";

import { Button } from "@/components/ui/button";
import { hasActiveDialog } from "@/components/ui/dialog-state";
import { toast, Toaster } from "@/components/ui/toast";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { collectionPath } from "@/features/collections/public";
import {
  captureDefaults,
  captureDropzoneOptions,
  isEditing,
} from "@/features/items/ui/forms/capture-draft";
import type { CaptureDefaults } from "@/features/items/ui/forms/capture-draft";
import { droppedFileImport } from "@/features/items/ui/forms/file-import";
import type { FileImportSource } from "@/features/items/ui/forms/file-import";
import { QuickCaptureForm } from "@/features/items/ui/forms/quick-capture-form";
import { rpcQuery } from "@/lib/orpc/query";

export const CaptureBoundary = ({
  collectionId: routeCollectionId,
  toolbar,
  renderActions,
  children,
}: {
  collectionId?: string;
  toolbar: ReactNode;
  renderActions: (actions: {
    destination: string;
    openNewItem: () => void;
  }) => ReactNode;
  children: ReactNode;
}) => {
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const currentCollection = collections.find(
    ({ id }) => id === routeCollectionId
  );
  const collectionId = currentCollection?.id;
  const destination =
    currentCollection === undefined
      ? "Inbox"
      : collectionPath(collections, currentCollection);
  const [draft, setDraft] = useState<
    (CaptureDefaults & { fileImport?: { source?: FileImportSource } }) | null
  >(null);
  const openNewItem = () => {
    setDraft(captureDefaults("", collectionId));
  };
  const openFileImport = (source?: FileImportSource) => {
    const next = {
      ...captureDefaults("", collectionId),
      fileImport: { source },
    };
    setDraft((current) => current ?? next);
  };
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
          className: "min-h-[70vh] space-y-6",
          onDrop: (event) => {
            if (
              isEditing(event.target) ||
              isEditing(document.activeElement) ||
              hasActiveDialog()
            ) {
              event.stopPropagation();
              return;
            }
            const source = droppedFileImport(event.dataTransfer);
            if (source) {
              event.preventDefault();
              event.stopPropagation();
              openFileImport(source);
            }
          },
        })}
      >
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 border-b pb-4 sm:flex">
          {toolbar}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  className="col-start-2 row-start-1 transition-colors sm:order-last"
                  size="lg"
                  aria-description={`Saves to ${destination}`}
                  disabled={!hydrated}
                  onClick={openNewItem}
                />
              }
            >
              <Plus aria-hidden="true" />
              New Item
            </TooltipTrigger>
            <TooltipContent role="tooltip">
              Saves to {destination}
            </TooltipContent>
          </Tooltip>
          <div className="col-span-2 row-start-2 flex flex-wrap items-center gap-x-3 gap-y-2 sm:ml-auto">
            <span className="text-xs text-muted-foreground">
              Paste content or drop files anywhere here to capture.
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={!hydrated}
              onClick={() => {
                openFileImport();
              }}
            >
              Import folder or ZIP
            </Button>
          </div>
        </div>
        {children}
      </div>
      {renderActions({ destination, openNewItem })}
      {draft && (
        <QuickCaptureForm
          defaults={draft}
          fileImport={draft.fileImport}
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
