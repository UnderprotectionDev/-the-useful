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
}: {
  value: string;
  label: string;
}) => (
  <Button
    variant="outline"
    aria-label={label}
    onClick={() => {
      copyOriginal(value).catch(() => {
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
const downloadOriginal = async (assetId: string, filename: string) => {
  const response = await fetch(`/api/assets/${assetId}`);
  if (!response.ok) {
    throw new Error("Download failed");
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

export const DownloadContent = ({
  assetId,
  filename,
  label = filename,
}: {
  assetId: string;
  filename: string;
  label?: string;
}) => {
  const [downloading, setDownloading] = useState(false);
  return (
    <Button
      variant="outline"
      aria-label={`Download ${label}`}
      aria-busy={downloading}
      disabled={downloading}
      focusableWhenDisabled
      onClick={() => {
        setDownloading(true);
        void toast
          .promise(downloadOriginal(assetId, filename), {
            loading: { title: "Downloading…" },
            success: { title: "Download started" },
            error: { title: "Download failed. Try again." },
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
      {downloading ? "Downloading…" : "Download"}
    </Button>
  );
};
