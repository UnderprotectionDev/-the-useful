// Finite, portable formatting values shared by the editor and Content schema.
export const textFonts = [
  "sans-serif",
  "serif",
  "monospace",
  "system-ui",
  "Arial",
  "Verdana",
  "Georgia",
  "Times New Roman",
  "Courier New",
] as const;
export const textSizes = [
  "10px",
  "12px",
  "14px",
  "16px",
  "18px",
  "20px",
  "24px",
  "28px",
  "32px",
  "36px",
  "42px",
  "48px",
] as const;
export const textColors = [
  "#374151",
  "#b91c1c",
  "#9a3412",
  "#854d0e",
  "#166534",
  "#1d4ed8",
  "#6d28d9",
] as const;
export const highlightColors = [
  "#fef08a",
  "#fed7aa",
  "#fecdd3",
  "#bbf7d0",
  "#bfdbfe",
  "#ddd6fe",
] as const;

// Stored colors stay portable; the dark theme displays a lighter ink for each
// so text keeps at least 4.5:1 on the background. Highlights keep their pastel
// fill with dark ink.
const textColorDisplay: Record<string, string> = {
  "#374151": "#9ca3af",
  "#b91c1c": "#f87171",
  "#9a3412": "#fb923c",
  "#854d0e": "#facc15",
  "#166534": "#4ade80",
  "#1d4ed8": "#60a5fa",
  "#6d28d9": "#a78bfa",
};
export const displayTextColor = (value: string): string =>
  textColorDisplay[value] ?? value;
export const identityColor = (value: string) => value;
// A literal value, so copied HTML keeps readable highlight text elsewhere.
// Coloured text inside a highlight also takes this ink: the light display
// colours would not read on the pastel fill.
export const highlightInk = "#151515";

export const textAlignments = ["left", "center", "right", "justify"] as const;

export const allowedStyle = <T extends string>(
  value: unknown,
  values: readonly T[]
) => values.find((candidate) => candidate === value) ?? null;
