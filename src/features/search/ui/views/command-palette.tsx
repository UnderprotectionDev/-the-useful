import { HotkeysProvider, useHotkey } from "@tanstack/react-hotkeys";
import { Search } from "lucide-react";
import { Suspense, useRef, useState } from "react";
import type { ComponentProps } from "react";

import { paletteHandle } from "@/components/layout/quick-search";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { InspectImage } from "@/features/items/public";
import type { ImageTarget } from "@/features/search/ui/components/palette-item-actions";
import { preloadable } from "@/lib/preloadable";

const paletteScope = "command-palette";
const [PaletteSearch] = preloadable(async () => {
  const { PaletteSearch: View } =
    await import("@/features/search/ui/components/palette-search");
  return { default: View };
});

// Accepts typing until the palette arrives, so its first use loses no text.
const PaletteFallback = ({
  query,
  onQueryChange,
}: {
  query: string;
  onQueryChange: (query: string) => void;
}) => (
  <div className="px-3 pt-2">
    <InputGroup className="h-10! gap-2 rounded-sm! border-input bg-background px-3">
      <InputGroupAddon className="px-0!">
        <Search aria-hidden="true" className="size-4" />
      </InputGroupAddon>
      <InputGroupInput
        aria-label="Search Items and Collections"
        className="p-0 text-body caret-primary placeholder:text-subtle-foreground"
        maxLength={300}
        value={query}
        placeholder="Search Items and Collections"
        onChange={(event) => {
          onQueryChange(event.target.value);
        }}
      />
    </InputGroup>
  </div>
);

const PaletteBody = ({
  query,
  ...props
}: { query: string } & Omit<
  ComponentProps<typeof PaletteSearch>,
  "initialQuery"
>) => {
  const [loadingQuery, setLoadingQuery] = useState(query);
  return (
    <Suspense
      fallback={
        <PaletteFallback query={loadingQuery} onQueryChange={setLoadingQuery} />
      }
    >
      <PaletteSearch initialQuery={loadingQuery} {...props} />
    </Suspense>
  );
};

type PaletteHandoff =
  | { kind: "newItem" }
  | { kind: "image"; target: ImageTarget };

const PaletteDialog = ({
  destination,
  onNewItem,
}: {
  destination: string;
  onNewItem: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<ImageTarget | null>(null);
  const [afterClose, setAfterClose] = useState<PaletteHandoff | null>(null);
  const navigating = useRef(false);
  const popup = useRef<HTMLDivElement>(null);
  useHotkey(
    "Mod+K",
    () => {
      if (open) {
        setOpen(false);
      } else {
        paletteHandle.openWithPayload({});
      }
    },
    {
      enabled: !image && afterClose === null,
      ignoreDefaultPrevented: true,
      requireReset: true,
    }
  );
  const handoff = (action: PaletteHandoff) => {
    setAfterClose(action);
    setOpen(false);
  };
  return (
    <>
      <Dialog
        handle={paletteHandle}
        open={open}
        onOpenChange={(next) => {
          if (next) {
            navigating.current = false;
            setAfterClose(null);
          }
          setOpen(next);
        }}
        onOpenChangeComplete={(next) => {
          if (!next) {
            if (afterClose?.kind === "newItem") {
              onNewItem();
            } else if (afterClose?.kind === "image") {
              setImage(afterClose.target);
            }
            setAfterClose(null);
          }
        }}
      >
        {({ payload }) => (
          <DialogContent
            ref={popup}
            className="top-[min(120px,13.333dvh)] flex h-[min(600px,calc(86.667dvh-12px))] max-w-[calc(100%-24px)] translate-y-0 flex-col gap-0 overflow-hidden p-0 font-sans shadow-[inset_0_0_0_1px_var(--border-raised),0_12px_32px_var(--scrim)] sm:max-w-[min(960px,calc(100%-24px))]"
            showCloseButton={false}
            allowedHotkeyScopes={[paletteScope]}
            finalFocus={() => !navigating.current}
          >
            <DialogHeader className="sr-only">
              <DialogTitle>Command Palette</DialogTitle>
              <DialogDescription>
                Search and open Items and Collections.
              </DialogDescription>
            </DialogHeader>
            {open && (
              <PaletteBody
                // A trigger's payload arrives one render after it opens the dialog.
                key={`${payload?.collectionId}:${payload?.query}`}
                query={payload?.query ?? ""}
                initialCollectionId={payload?.collectionId}
                destination={destination}
                onNewItem={() => {
                  handoff({ kind: "newItem" });
                }}
                onOpenImage={(target) => {
                  handoff({ kind: "image", target });
                }}
                onClose={() => {
                  setOpen(false);
                }}
                onNavigate={(differentTarget) => {
                  navigating.current = differentTarget;
                  // Base UI refocuses the dialog when its focused input is
                  // removed, which could take focus from the new page.
                  popup.current?.focus();
                  setOpen(false);
                }}
              />
            )}
          </DialogContent>
        )}
      </Dialog>
      {image && (
        <InspectImage
          {...image}
          onClose={() => {
            setImage(null);
          }}
        />
      )}
    </>
  );
};

export const CommandPalette = (props: ComponentProps<typeof PaletteDialog>) => (
  <HotkeysProvider scope={paletteScope}>
    <PaletteDialog {...props} />
  </HotkeysProvider>
);
