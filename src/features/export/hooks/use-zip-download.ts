import { useState } from "react";

import { downloadFile } from "@/lib/download";

// Preparation happens on the server while the request is open; "started"
// means the browser received the complete ZIP.
export const useZipDownload = () => {
  const [phase, setPhase] = useState<
    "idle" | "preparing" | "failed" | "started"
  >("idle");
  const start = async (path: string, filename: string) => {
    setPhase("preparing");
    try {
      await downloadFile(path, filename);
      setPhase("started");
    } catch {
      setPhase("failed");
    }
  };
  return { phase, start };
};
