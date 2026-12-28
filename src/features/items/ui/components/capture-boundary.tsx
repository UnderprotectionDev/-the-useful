import { useSuspenseQuery } from "@tanstack/react-query";
import { useHydrated, useNavigate } from "@tanstack/react-router";
import { FilePenLine, FolderInput, Plus } from "lucide-react";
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
import type { DropzoneRootProps } from "react-dropzone";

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

// Files dragged from outside, until they leave or land. Follows the document
// rather than the dropzone, whose flag stays set when an editor takes the drop.
const DropCue = ({ destination }: { destination: string }) => {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const over = (event: DragEvent) => {
      setDragging(event.dataTransfer?.types.includes("Files") === true);
    };
    const leave = (event: DragEvent) => {
      if (event.relatedTarget === null) {
        setDragging(false);
      }
    };
    const end = () => {
      setDragging(false);
    };
    document.addEventListener("dragenter", over);
    document.addEventListener("dragleave", leave);
    document.addEventListener("drop", end, true);
    return () => {
      document.removeEventListener("dragenter", over);
      document.removeEventListener("dragleave", leave);
      document.removeEventListener("drop", end, true);
    };
  }, []);
  return (
    dragging &&
    !isEditing(document.activeElement) &&
    !hasActiveDialog() && (
      <div className="pointer-events-none fixed inset-2 z-50 grid place-items-center rounded-lg border-2 border-dashed border-ring bg-background/90">
        <p className="text-title font-semibold">
          Drop to save to {destination}
        </p>
      </div>
    )
  );
};

type NewItemProps = typeof captureIntent & {
  "aria-description": string;
  onClick: () => void;
};

// Pages open New Item for the current destination through the boundary by
// spreading these props on their own button.
const NewItemContext = createContext<{
  trigger: NewItemProps | null;
  resuming: boolean;
} | null>(null);

export const useNewItem = () => use(NewItemContext)?.trigger ?? null;

const CaptureIcon = ({
  resuming,
  compact = false,
}: {
  resuming: boolean;
  compact?: boolean;
}) => {
  const Icon = resuming ? FilePenLine : Plus;
  return (
    <Icon
      aria-hidden="true"
      className={compact ? "size-3.5 stroke-[2.4]" : undefined}
    />
  );
};

export const CaptureButton = () => {
  const capture = use(NewItemContext);
  const resuming = capture?.resuming === true;
  return (
    <Button
      variant="outline"
      disabled={!capture?.trigger}
      {...capture?.trigger}
    >
      <CaptureIcon resuming={resuming} />
      {resuming ? "Resume draft" : "New Item"}
    </Button>
  );
};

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
  // Every draft keeps its form mounted; only the last one can be open. So does
  // a discarded one, for as long as its notice offers Undo.
  const [capture, setCapture] = useState<{
    drafts: Draft[];
    discarded: Draft[];
    open: boolean;
  }>({ drafts: [], discarded: [], open: false });
  const { drafts, discarded, open } = capture;
  const resuming = drafts.length > 0 && !open;
  const hint = resuming ? "Continues your draft" : `Saves to ${destination}`;
  const openNewItem = useCallback(() => {
    const next = newDraft(captureDefaults("", collectionId));
    setCapture((current) => ({
      ...current,
      drafts: current.drafts.length > 0 ? current.drafts : [next],
      open: true,
    }));
  }, [collectionId]);
  const openCapture = useCallback((next: Draft) => {
    // A pasted draft can still be waiting for the form to load.
    setCapture((current) =>
      current.open
        ? current
        : { ...current, drafts: [...current.drafts, next], open: true }
    );
  }, []);
  const closeDraft = (key: string) => {
    setCapture((current) => ({
      ...current,
      drafts: current.drafts.filter((draft) => draft.key !== key),
      open: false,
    }));
  };
  const discardDraft = (draft: Draft) => {
    const others = (entries: Draft[]) =>
      entries.filter(({ key }) => key !== draft.key);
    setCapture((current) => ({
      drafts: others(current.drafts),
      discarded: [...others(current.discarded), draft],
      open: false,
    }));
    const toastId = toast.add({
      title: "Draft discarded",
      type: "success",
      onClose: () => {
        setCapture((current) => ({
          ...current,
          discarded: others(current.discarded),
        }));
      },
      actionProps: {
        children: "Undo",
        "aria-label": "Undo discarding the draft",
        onClick: () => {
          setCapture((current) =>
            current.discarded.includes(draft)
              ? {
                  drafts: [...current.drafts, draft],
                  discarded: others(current.discarded),
                  open: true,
                }
              : current
          );
          toast.close(toastId);
        },
      },
    });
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
  const { onDrop: captureFiles, ...dropzoneRoot }: DropzoneRootProps =
    dropzone.getRootProps({
      className: compact
        ? "relative min-h-screen bg-sidebar pb-2 pl-[60px] pr-2"
        : "min-h-[70vh] space-y-6",
    });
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
          <CaptureIcon resuming={resuming} compact={compact} />
          <span className={compact ? "sr-only" : undefined}>New Item</span>
        </TooltipTrigger>
        <TooltipContent role="tooltip" side="right">
          {hint}
        </TooltipContent>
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
    () => ({
      trigger: hydrated
        ? { ...captureIntent, "aria-description": hint, onClick: openNewItem }
        : null,
      resuming,
    }),
    [hint, hydrated, openNewItem, resuming]
  );
  return (
    <Toaster>
      <NewItemContext value={newItem}>
        <div
          {...dropzoneRoot}
          onDrop={(event) => {
            // Left untouched: React sees a drop on an editor's block before
            // the editor does.
            if (
              isEditing(event.target) ||
              isEditing(document.activeElement) ||
              hasActiveDialog()
            ) {
              return;
            }
            const source = droppedFileImport(event.dataTransfer);
            if (source) {
              event.preventDefault();
              event.stopPropagation();
              openFileImport(source);
              return;
            }
            captureFiles?.(event);
          }}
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
      {!open && <DropCue destination={destination} />}
      {renderActions({ hint, openNewItem })}
      {[...drafts, ...discarded].map((draft, index) => (
        <QuickCaptureForm
          key={draft.key}
          open={open && index === drafts.length - 1}
          discarded={index >= drafts.length}
          defaults={draft}
          fileImport={draft.fileImport}
          onClose={() => {
            closeDraft(draft.key);
          }}
          onCancel={({ started }) => {
            if (started) {
              discardDraft(draft);
            } else {
              closeDraft(draft.key);
            }
          }}
          onKeep={() => {
            setCapture((current) => ({ ...current, open: false }));
            toast.add({
              title: "Draft kept in this tab",
              description:
                "Use New Item to resume before reloading or closing this tab.",
            });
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
