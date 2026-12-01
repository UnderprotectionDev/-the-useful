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
export const textAlignments = ["left", "center", "right", "justify"] as const;

export const allowedStyle = <T extends string>(
  value: unknown,
  values: readonly T[]
) => values.find((candidate) => candidate === value) ?? null;
