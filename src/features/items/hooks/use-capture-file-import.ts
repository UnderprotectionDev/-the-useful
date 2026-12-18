import { createClientOnlyFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";

import type {
  FileImportPreview,
  FileImportSource,
} from "@/features/items/ui/forms/file-import";

const readImport = createClientOnlyFn(
  async (source: FileImportSource, signal: AbortSignal) => {
    const { prepareFileImport } =
      await import("@/features/items/ui/forms/file-import.client");
    return await prepareFileImport(source, signal);
  }
);

export const useCaptureFileImport = (initialSource?: FileImportSource) => {
  const [source, setSource] = useState(initialSource);
  const [completed, setCompleted] = useState<{
    source: FileImportSource;
    result: FileImportPreview | string;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    if (source !== undefined) {
      const complete = (result: FileImportPreview | string) => {
        if (!controller.signal.aborted) {
          setCompleted({ source, result });
        }
      };
      void readImport(source, controller.signal)
        .then(complete)
        .catch(() => {
          complete("Unable to prepare files. Try again.");
        });
    }
    return () => {
      controller.abort();
    };
  }, [source]);
  const result = completed?.source === source ? completed?.result : undefined;
  return {
    source,
    selectSource: (next: FileImportSource) => {
      setCompleted(undefined);
      setSource(next);
    },
    pending: source !== undefined && result === undefined,
    preview: typeof result === "string" ? undefined : result,
    error: typeof result === "string" ? result : undefined,
  };
};
