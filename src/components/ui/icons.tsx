import { createLucideIcon } from "lucide-react";

// Glyphs Paper draws differently from Lucide. Everything else comes from
// Lucide directly; these take the same props.
const drawn = (name: string, ...paths: string[]) =>
  createLucideIcon(
    name,
    paths.map((d) => ["path", { d, key: d }])
  );

export const ActiveIcon = createLucideIcon("active", [
  ["rect", { x: 4, y: 4, width: 16, height: 16, rx: 4, key: "box" }],
]);
export const AllItemsIcon = createLucideIcon(
  "all-items",
  [
    [3, 3],
    [14, 3],
    [3, 14],
    [14, 14],
  ].map(([x, y]) => [
    "rect",
    { x, y, width: 7, height: 7, rx: 1.5, key: `${x}-${y}` },
  ])
);
export const ArchivedIcon = createLucideIcon("archived", [
  ["rect", { x: 3, y: 4, width: 18, height: 4, rx: 1, key: "lid" }],
  [
    "path",
    { d: "M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4", key: "box" },
  ],
]);
export const CodeTextIcon = drawn("code-text", "M9 6l-6 6 6 6M15 6l6 6-6 6");
export const CollectionsIcon = drawn(
  "collections",
  "M12 3 22 8.5 12 14 2 8.5 12 3ZM3 13l9 5 9-5M3 17l9 5 9-5"
);
export const CopyPagesIcon = createLucideIcon("copy-pages", [
  ["rect", { x: 9, y: 9, width: 12, height: 12, rx: 2, key: "front" }],
  ["path", { d: "M5 15V5a2 2 0 0 1 2-2h10", key: "back" }],
]);
export const DisplayIcon = createLucideIcon("display", [
  [
    "path",
    { d: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0", key: "rails" },
  ],
  ["circle", { cx: 16, cy: 6, r: 2, key: "top" }],
  ["circle", { cx: 10, cy: 12, r: 2, key: "middle" }],
  ["circle", { cx: 18, cy: 18, r: 2, key: "bottom" }],
]);
export const EditIcon = drawn("edit", "M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4");
export const FetchedIcon = drawn("fetched", "M5.25 12.75l4.5 4.5 9-10.5");
export const FileSheetIcon = drawn(
  "file-sheet",
  "M13.5 3H6.75A2.25 2.25 0 0 0 4.5 5.25v13.5A2.25 2.25 0 0 0 6.75 21h10.5a2.25 2.25 0 0 0 2.25-2.25V9L13.5 3zM13.5 3v6h6"
);
export const FilterIcon = drawn("filter", "M3 5h18l-7 8.5V19l-4 2v-7.5L3 5z");
export const HomeIcon = drawn(
  "home",
  "M3.75 10.5L12 3.75 20.25 10.5v9.75H15v-6H9v6H3.75z"
);
export const InspectorIcon = createLucideIcon("inspector", [
  ["rect", { x: 3, y: 4, width: 18, height: 16, rx: 2, key: "page" }],
  ["path", { d: "M15 4v16", key: "side" }],
]);
export const LandsIcon = drawn("lands", "M12 4.5V18M6 12l6 6 6-6");
export const LinkDraftIcon = drawn(
  "link-draft",
  "M9.75 14.25a4.5 4.5 0 0 0 6.3 0l3-3a4.5 4.5 0 0 0-6.3-6.3l-1.2 1.2",
  "M14.25 9.75a4.5 4.5 0 0 0-6.3 0l-3 3a4.5 4.5 0 0 0 6.3 6.3l1.2-1.2"
);
export const PictureIcon = createLucideIcon("picture", [
  [
    "rect",
    { x: 3.75, y: 4.5, width: 16.5, height: 15, rx: 2.25, key: "frame" },
  ],
  [
    "circle",
    {
      cx: 9,
      cy: 9.75,
      r: 1.5,
      fill: "currentColor",
      stroke: "none",
      key: "sun",
    },
  ],
  ["path", { d: "M4.5 17.25l5.25-4.5 3.75 3 2.25-1.8 3.75 3.3", key: "hill" }],
]);
export const PinnedIcon = createLucideIcon("pinned", [
  [
    "path",
    {
      d: "M15 3l6 6-3 1.5-3.75 3.75-.75 5.25-9-9 5.25-.75L13.5 6 15 3z",
      fill: "currentColor",
      strokeWidth: 1.8,
      key: "head",
    },
  ],
  ["path", { d: "M8.25 15.75l-4.5 4.5", strokeWidth: 2.1, key: "needle" }],
]);
export const PreviewIcon = createLucideIcon("preview", [
  [
    "path",
    { d: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z", key: "lid" },
  ],
  ["circle", { cx: 12, cy: 12, r: 3, key: "iris" }],
]);
export const ReadOnlyIcon = createLucideIcon("read-only", [
  ["rect", { x: 5, y: 11, width: 14, height: 10, rx: 2, key: "body" }],
  ["path", { d: "M8 11V7a4 4 0 0 1 8 0v4", key: "shackle" }],
]);
export const ReturnFolderIcon = drawn(
  "return-folder",
  "M3 18V6a1.5 1.5 0 0 1 1.5-1.5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 8.5V18a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18Z"
);
export const ReturnsIcon = drawn("returns", "M5 12.5l4.5 4.5L19 7.5");
export const ReviewIcon = drawn(
  "review",
  "M12 3l2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1L12 3z"
);
export const SearchGlassIcon = createLucideIcon("search-glass", [
  ["circle", { cx: 11, cy: 11, r: 7, key: "glass" }],
  ["path", { d: "M20 20l-4-4", key: "handle" }],
]);
export const TextLinesIcon = drawn(
  "text-lines",
  "M4.5 6h15M4.5 12h15M4.5 18h9"
);
export const TickIcon = drawn("tick", "M5 12l5 5L20 7");
export const TrashIcon = drawn("trash", "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13");
export const InTrashIcon = drawn(
  "in-trash",
  "M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"
);
