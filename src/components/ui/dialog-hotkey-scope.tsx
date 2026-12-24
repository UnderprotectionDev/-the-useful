import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { useId } from "react";
import type { ReactNode } from "react";

// Mounted inside each dialog's portal, so the scope exists only for that
// dialog's visible lifetime (including its closing transition).
export const DialogHotkeyScope = ({
  children,
  allow,
  enabled,
}: {
  children: ReactNode;
  allow?: string[];
  enabled?: boolean;
}) => (
  <HotkeysProvider
    scope={`dialog-${useId()}`}
    exclusive={allow ? { allow } : true}
    enabled={enabled}
  >
    {children}
  </HotkeysProvider>
);
