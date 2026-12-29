import {
  Archive,
  CircleDashed,
  CircleMinus,
  RotateCw,
  ShieldCheck,
  Square,
} from "lucide-react";

export const searchPopupClass =
  "gap-0 rounded-md p-0 inset-ring-1 inset-ring-input max-h-(--available-height) max-w-(--available-width) overflow-y-auto";

export const validityIcons = {
  unspecified: CircleDashed,
  verified: ShieldCheck,
  "needs-reverification": RotateCw,
  deprecated: CircleMinus,
};

export const lifecycleIcons = { active: Square, archived: Archive };

export const moreSuccessors = (count: number) =>
  count > 1 ? ` and ${count - 1} more` : "";
