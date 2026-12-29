import { useNavigate } from "@tanstack/react-router";
import { createContext, use, useState } from "react";
import type { ReactNode } from "react";

import type { ContentDocument } from "@/features/items/content/schema";
import type { ItemDetail } from "@/features/items/schemas";
import { captureDefaults } from "@/features/items/ui/forms/capture-draft";
import type { CaptureDefaults } from "@/features/items/ui/forms/capture-draft";
import { QuickCaptureForm } from "@/features/items/ui/forms/lazy-quick-capture-form";

interface TemplateDraft {
  source: ItemDetail;
  defaults: CaptureDefaults;
}

const templateDraft = (
  source: ItemDetail,
  document: ContentDocument
): TemplateDraft => ({
  source,
  defaults: {
    content: { document, files: [] },
    metadata: {
      ...captureDefaults("").metadata,
      title: source.title,
      itemType: "Note",
    },
  },
});

const TemplateDraftContext = createContext<(draft: TemplateDraft) => void>(
  () => {
    throw new Error("Creating from a template needs TemplateItemDrafts.");
  }
);

// Opens a filled template as an editable draft of a new Item.
export const useCreateFromTemplate = () => {
  const openDraft = use(TemplateDraftContext);
  return (source: ItemDetail, document: ContentDocument) => {
    openDraft(templateDraft(source, document));
  };
};

// Holds the draft above the Item page: a refetch that finds the template
// revised, Trashed or unreachable replaces that page, not the draft.
export const TemplateItemDrafts = ({ children }: { children: ReactNode }) => {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<TemplateDraft | null>(null);
  const close = () => {
    setDraft(null);
  };
  return (
    <TemplateDraftContext value={setDraft}>
      {children}
      {draft && (
        <QuickCaptureForm
          open
          fromTemplate
          defaults={draft.defaults}
          derivedFrom={draft.source}
          onClose={close}
          onCancel={close}
          onSaved={({ id: itemId }) => {
            close();
            void navigate({ to: "/items/$itemId", params: { itemId } });
          }}
        />
      )}
    </TemplateDraftContext>
  );
};
