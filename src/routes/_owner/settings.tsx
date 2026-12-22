import { createFileRoute } from "@tanstack/react-router";

import {
  SettingsError,
  SettingsLoading,
  SettingsView,
} from "@/features/settings/ui/views/settings-view";
import { rpcQuery } from "@/lib/orpc/query";

export const Route = createFileRoute("/_owner/settings")({
  loader: async ({ context }) => {
    await context.queryClient.query(
      // The counts describe the ZIP the server would build now.
      rpcQuery.exports.librarySummary.queryOptions({ staleTime: 0 })
    );
  },
  pendingComponent: SettingsLoading,
  errorComponent: SettingsError,
  component: SettingsView,
});
