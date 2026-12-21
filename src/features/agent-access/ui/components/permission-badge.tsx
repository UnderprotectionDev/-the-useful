import { Check, Minus } from "lucide-react";

import { Badge } from "@/components/ui/badge";

// "Allowed" is an outlined badge; "Disabled" drops the outline (Paper 14.1).
// In the table the row names the permission; elsewhere pass its label.
export const PermissionBadge = ({
  allowed,
  label,
}: {
  allowed: boolean;
  label?: string;
}) => {
  const state = allowed ? "allowed" : "disabled";
  return (
    <Badge variant={allowed ? "default" : "ghost"}>
      {allowed ? (
        <Check aria-hidden="true" strokeWidth={1.75} />
      ) : (
        <Minus aria-hidden="true" strokeWidth={1.75} />
      )}
      {label === undefined
        ? state.charAt(0).toUpperCase() + state.slice(1)
        : `${label} ${state}`}
    </Badge>
  );
};
