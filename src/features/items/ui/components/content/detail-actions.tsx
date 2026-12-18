import { CopyIcon, DownloadIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { downloadFile } from "@/lib/download";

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

export const DownloadButton = ({
  path,
  filename,
  label,
  text,
  variant = "outline",
  size = "default",
  className,
}: {
  path: string;
  filename: string;
  label: string;
  // Visible text; an icon-only button shows none.
  text?: string;
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "icon-sm";
  className?: string;
}) => {
  const [downloading, setDownloading] = useState(false);
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      aria-label={label}
      aria-busy={downloading}
      disabled={downloading}
      focusableWhenDisabled
      onClick={() => {
        setDownloading(true);
        void toast
          .promise(downloadFile(path, filename), {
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
      {text !== undefined && <span>{downloading ? "Downloading…" : text}</span>}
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
  <DownloadButton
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
  <DownloadButton
    path={`/api/items/${itemId}/package`}
    filename={`${title}.zip`}
    label="Download package"
    text="Download package"
  />
);
