import { createFileRoute } from "@tanstack/react-router";

import { SettingsView } from "@/features/settings/ui/views/settings-view";

export const Route = createFileRoute("/_owner/settings")({
  component: SettingsView,
});
