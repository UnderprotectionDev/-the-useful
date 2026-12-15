import { CopyIcon, DownloadIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

export const copyOriginal = async (value: string) => {
  await navigator.clipboard.writeText(value);
  toast.add({ title: "Copied", type: "success" });
};

export const CopyContent = ({
  value,
  label,
  onFailure,
}: {
  value: string;
  label: string;
  onFailure?: () => void;
}) => (
  <Button
    variant="outline"
    aria-label={label}
    onClick={() => {
      copyOriginal(value).catch(() => {
        onFailure?.();
        toast.add({
          title: "Copy failed",
          description: "Select the original text to copy it manually.",
          type: "error",
        });
      });
    }}
  >
    <CopyIcon aria-hidden="true" />
    Copy
  </Button>
);

// Fetching first lets a failed download raise the required error toast;
// a plain attachment link would fail silently.
const downloadOriginal = async (path: string, filename: string) => {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error("Download failed", { cause: response.status });
  }
  const url = URL.createObjectURL(await response.blob());
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
  } finally {
    // The browser consumes the object URL after the click has been dispatched.
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  }
};

const Download = ({
  path,
  filename,
  label,
  text,
}: {
  path: string;
  filename: string;
  label: string;
  text: string;
}) => {
  const [downloading, setDownloading] = useState(false);
  return (
    <Button
      variant="outline"
      aria-label={label}
      aria-busy={downloading}
      disabled={downloading}
      focusableWhenDisabled
      onClick={() => {
        setDownloading(true);
        void toast
          .promise(downloadOriginal(path, filename), {
            loading: { title: "Downloading…" },
            success: { title: "Download started" },
            error: (error: unknown) => ({
              title:
                error instanceof Error && error.cause === 409
                  ? "Rename conflicting file paths and try again."
                  : "Download failed. Try again.",
            }),
          })
          .catch(() => {
            // The shared toast reports the failed file request.
          })
          .finally(() => {
            setDownloading(false);
          });
      }}
    >
      <DownloadIcon aria-hidden="true" />
      {downloading ? "Downloading…" : text}
    </Button>
  );
};

export const DownloadContent = ({
  assetId,
  filename,
  label = filename,
}: {
  assetId: string;
  filename: string;
  label?: string;
}) => (
  <Download
    path={`/api/assets/${assetId}`}
    filename={filename}
    label={`Download ${label}`}
    text="Download"
  />
);

export const DownloadPackage = ({
  itemId,
  title,
}: {
  itemId: string;
  title: string;
}) => (
  <Download
    path={`/api/items/${itemId}/package`}
    filename={`${title}.zip`}
    label="Download package"
    text="Download package"
  />
);
