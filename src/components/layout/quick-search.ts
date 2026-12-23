import { Dialog } from "@base-ui/react/dialog";

interface PalettePayload {
  collectionId?: string;
  query?: string;
}

// Shared by the Command Palette and the controls that open it. Search imports
// Collections, so Collections cannot import this from Search.
export const paletteHandle = Dialog.createHandle<PalettePayload>();

export const searchFieldId = "library-search";
