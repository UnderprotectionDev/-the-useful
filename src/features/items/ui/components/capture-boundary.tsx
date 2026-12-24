import { useSuspenseQuery } from "@tanstack/react-query";
import { useHydrated, useNavigate } from "@tanstack/react-router";
import { FolderInput, Plus } from "lucide-react";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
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
import {
  captureIntent,
  QuickCaptureForm,
} from "@/features/items/ui/forms/lazy-quick-capture-form";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

type Draft = CaptureDefaults & {
  key: string;
  fileImport?: { source?: FileImportSource };
};

const newDraft = (defaults: CaptureDefaults): Draft => ({
  ...defaults,
  key: crypto.randomUUID(),
});

type NewItemProps = typeof captureIntent & { onClick: () => void };

// Pages open New Item for the current destination through the boundary by
// spreading these props on their own button.
const NewItemContext = createContext<NewItemProps | null>(null);

export const useNewItem = () => use(NewItemContext);

export const CaptureBoundary = ({
  collectionId: routeCollectionId,
  libraryShell,
  renderToolbar,
  renderActions,
  children,
}: {
  collectionId?: string;
  libraryShell: boolean;
  renderToolbar: (captureActions: ReactNode) => ReactNode;
  renderActions: (actions: {
    hint: string;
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
  // Every draft keeps its form mounted; only the last one can be open.
  const [capture, setCapture] = useState<{
    drafts: Draft[];
    open: boolean;
  }>({ drafts: [], open: false });
  const { drafts, open } = capture;
  const hint =
    drafts.length > 0 && !open
      ? "Continues your draft"
      : `Saves to ${destination}`;
  const openNewItem = useCallback(() => {
    const next = newDraft(captureDefaults("", collectionId));
    setCapture((current) => ({
      drafts: current.drafts.length > 0 ? current.drafts : [next],
      open: true,
    }));
  }, [collectionId]);
  const openCapture = useCallback((next: Draft) => {
    // A pasted draft can still be waiting for the form to load.
    setCapture((current) =>
      current.open ? current : { drafts: [...current.drafts, next], open: true }
    );
  }, []);
  const closeDraft = (key: string) => {
    setCapture((current) => ({
      drafts: current.drafts.filter((draft) => draft.key !== key),
      open: false,
    }));
  };
  const openFileImport = (source?: FileImportSource) => {
    openCapture({
      ...newDraft(captureDefaults("", collectionId)),
      fileImport: { source },
    });
  };
  const dropzone = useDropzone({
    ...captureDropzoneOptions,
    noPaste: true,
    disabled: open,
    onDrop: (files, rejections, event) => {
      if (isEditing(event.target) || isEditing(document.activeElement)) {
        return;
      }
      if (files.length > 0 && !rejections.length) {
        openCapture(newDraft(captureDefaults(files, collectionId)));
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
        open ||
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
        openCapture(
          newDraft(
            captureDefaults(files.length > 0 ? files : text, collectionId)
          )
        );
      }
    };
    document.addEventListener("paste", paste);
    return () => {
      document.removeEventListener("paste", paste);
    };
  }, [collectionId, open, openCapture]);
  const compact = libraryShell;
  const captureActions = (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              className={cn(
                "transition-colors",
                compact ? "rounded-lg" : "col-start-2 row-start-1 sm:order-last"
              )}
              size={compact ? "icon-lg" : "lg"}
              data-new-item=""
              aria-description={hint}
              disabled={!hydrated}
              {...captureIntent}
              onClick={openNewItem}
            />
          }
        >
          <Plus
            aria-hidden="true"
            className={compact ? "size-3.5 stroke-[2.4]" : undefined}
          />
          <span className={compact ? "sr-only" : undefined}>New Item</span>
        </TooltipTrigger>
        <TooltipContent role="tooltip">{hint}</TooltipContent>
      </Tooltip>
      {/* The rail shows New Item alone until it is hovered or focused. */}
      <div
        className={
          compact
            ? "opacity-0 transition-opacity group-focus-within/capture:opacity-100 group-hover/capture:opacity-100 pointer-coarse:opacity-100"
            : "col-span-2 row-start-2 flex flex-wrap items-center gap-x-3 gap-y-2 sm:ml-auto"
        }
      >
        <span className={compact ? "sr-only" : "text-xs text-muted-foreground"}>
          Paste content or drop files anywhere here to capture.
        </span>
        <Button
          type="button"
          variant={compact ? "ghost" : "outline"}
          size={compact ? "icon-lg" : "default"}
          title={compact ? "Import folder or ZIP" : undefined}
          disabled={!hydrated}
          {...captureIntent}
          onClick={() => {
            openFileImport();
          }}
        >
          {compact && <FolderInput aria-hidden="true" />}
          <span className={compact ? "sr-only" : undefined}>
            Import folder or ZIP
          </span>
        </Button>
      </div>
    </>
  );
  const newItem = useMemo(
    () => (hydrated ? { ...captureIntent, onClick: openNewItem } : null),
    [hydrated, openNewItem]
  );
  return (
    <Toaster>
      <NewItemContext value={newItem}>
        <div
          {...dropzone.getRootProps({
            className: compact
              ? "relative min-h-screen bg-sidebar pb-2 pl-[60px] pr-2"
              : "min-h-[70vh] space-y-6",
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
          <div
            className={
              compact
                ? "h-14"
                : "grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 border-b pb-4 sm:flex"
            }
          >
            {renderToolbar(captureActions)}
          </div>
          {compact ? (
            <div className="min-h-[calc(100vh-64px)] rounded-lg bg-background px-4 pt-5 pb-6 has-[[data-page=flush]]:overflow-hidden has-[[data-page=flush]]:p-0 md:px-8 md:pt-7 md:pb-8 md:has-[[data-page=flush]]:p-0">
              {children}
            </div>
          ) : (
            children
          )}
        </div>
      </NewItemContext>
      {renderActions({ hint, openNewItem })}
      {drafts.map((draft, index) => (
        <QuickCaptureForm
          key={draft.key}
          open={open && index === drafts.length - 1}
          defaults={draft}
          fileImport={draft.fileImport}
          onClose={() => {
            closeDraft(draft.key);
          }}
          onKeep={() => {
            setCapture((current) => ({ ...current, open: false }));
          }}
          onSaved={({ id: itemId, title }) => {
            closeDraft(draft.key);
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
      ))}
    </Toaster>
  );
};
