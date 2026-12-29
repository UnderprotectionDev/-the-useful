export {
  CaptureBoundary,
  CaptureButton,
} from "./ui/components/capture-boundary";
export { opensInPlace } from "./ui/components/item-summary-row";
export {
  ItemActionsMenu,
  WorkbenchContextMenu,
} from "./ui/components/item-actions-menu";
export { ItemDialog } from "./ui/components/item-dialog";
export { GalleryPreview } from "./ui/components/gallery-preview";
export { ItemReading } from "./ui/components/item-reading";
export { ItemDetailError, ItemDetailView } from "./ui/views/item-detail-view";

export { DetailContent } from "./ui/components/content/detail-content";
export { HighlightedCode } from "./ui/components/content/highlighted-code";
export { savedLink, SavedLinkFace } from "./ui/components/saved-link";
export { DetailProperties } from "./ui/components/detail-properties";
export { HistoryTab, TagChips } from "./ui/components/detail/item-inspector";
export { useTagUpdate } from "./hooks/use-tag-update";
export { FirstChangeNote } from "./ui/components/detail/agent-byline";
export { StancePill, ValidityIcon } from "./ui/components/detail/item-record";
export { ItemPath, SpaceSwatch } from "./ui/components/detail/item-path";

export { ConfirmationItem } from "./ui/components/confirmation-item";
export type { LifecycleDialogControl } from "./ui/components/lifecycle-confirmation";
export {
  LifecycleConfirmation,
  lifecycleErrorMessage,
} from "./ui/components/lifecycle-confirmation";

export { agentContext } from "./content/agent-context";
export { quickCopyBlocks } from "./content/quick-copy";
export { templateTitle } from "./content/templates";
export { originalText, assetNodes, assetPath } from "./content/serialization";
export {
  copyOriginal,
  copyText,
  DownloadContent,
} from "./ui/components/content/detail-actions";
export { codeBlockFiles } from "./ui/components/content/detail-files";
export { useOriginalFileText } from "./ui/components/content/file-text-query";
export { InspectImage } from "./ui/components/content/inspect-image";

export { contentExtensions } from "./content/extensions";
/** @public */
export { TemplateFillForm } from "./ui/forms/template-fill-form";
export {
  ItemThumbnail,
  itemAge,
  itemSourceLabel,
} from "./ui/components/item-thumbnail";
export {
  LinkedItemError,
  OrderMenu,
  OriginFilter,
  PropertyRow,
  WorkbenchPane,
  WorkbenchRow,
  focusSelectedRow,
  savedBy,
  useListEnd,
  useNarrowPreview,
  useSuccessor,
  useWorkbenchRows,
  useWorkbenchView,
} from "./ui/components/item-workbench";
export type { WorkbenchRows } from "./ui/components/item-workbench";
