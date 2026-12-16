import { CircleAlert, Download, Settings } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { downloadOriginal } from "@/lib/download";

export const SettingsView = () => {
  const [phase, setPhase] = useState<
    "idle" | "preparing" | "failed" | "started"
  >("idle");
  const preparing = phase === "preparing";

  const startExport = async () => {
    setPhase("preparing");
    try {
      await downloadOriginal("/api/export", "library-export.zip");
      setPhase("started");
    } catch {
      setPhase("failed");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader icon={Settings} title="Settings" />
      <section aria-labelledby="export-library">
        <Card className="max-w-2xl">
          <CardHeader>
            <h2 id="export-library" className="text-title font-semibold">
              Export Library
            </h2>
            <CardDescription>
              Download a ZIP with a JSON manifest, Markdown, and original files.
              Archived Items and Items in Trash are included. Permanently
              deleted Items are excluded.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              aria-busy={preparing}
              disabled={preparing}
              focusableWhenDisabled
              onClick={() => {
                void startExport();
              }}
            >
              <Download aria-hidden="true" />
              {phase === "failed" ? "Retry" : "Download export"}
            </Button>
            <output className="block text-sm text-muted-foreground empty:hidden">
              {preparing && "Preparing export…"}
              {phase === "started" && "Download started."}
            </output>
            {phase === "failed" && (
              <Alert variant="destructive">
                <CircleAlert aria-hidden="true" />
                <AlertDescription>
                  Unable to download the Library export. Try again.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
};
