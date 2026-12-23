import {
  CircleAlertIcon,
  DownloadIcon,
  FileIcon,
  InfoIcon,
  RotateCwIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { AssetAttributes } from "@/features/items/content/schema";
import { downloadFile } from "@/lib/download";
import { cn } from "@/lib/utils";

import { formatBytes } from "./detail-files";
import { fileKind } from "./file-language";

type Transfer = "idle" | "pending" | "started" | "failed";

// How long "Download started" stays before the file can be downloaded again;
// the same lifetime as a confirmation toast.
const STARTED_MS = 4000;

export const PreviewUnavailable = ({
  filename,
  className,
}: {
  filename: string;
  className?: string;
}) => {
  const kind = fileKind(filename);
  return (
    <div
      className={cn("flex flex-col items-center p-8 text-center", className)}
    >
      <FileIcon
        aria-hidden="true"
        strokeWidth={1.75}
        className="size-5 text-muted-foreground"
      />
      <p className="pt-4 text-title font-semibold tracking-title">
        Preview unavailable
      </p>
      <p className="pt-2 text-body-sm/[19px] text-muted-foreground">
        {kind === ""
          ? "This file can’t be previewed here."
          : `${kind} files can’t be previewed here.`}
      </p>
    </div>
  );
};

const transferActions = {
  idle: { icon: DownloadIcon, text: "Download", label: "Download" },
  pending: { icon: DownloadIcon, text: "Downloading…", label: "Download" },
  started: {
    icon: InfoIcon,
    text: "Download started",
    label: "Download started:",
  },
  failed: {
    icon: RotateCwIcon,
    text: "Retry download",
    label: "Retry download of",
  },
};

// One button carries every state, so keyboard focus survives each change.
const FileTransfer = ({ attrs }: { attrs: AssetAttributes }) => {
  const [transfer, setTransfer] = useState<Transfer>("idle");
  const { icon: Icon, text, label } = transferActions[transfer];
  useEffect(() => {
    const timer =
      transfer === "started"
        ? setTimeout(() => {
            setTransfer("idle");
          }, STARTED_MS)
        : undefined;
    return () => {
      clearTimeout(timer);
    };
  }, [transfer]);
  const download = async () => {
    setTransfer("pending");
    try {
      await downloadFile(`/api/assets/${attrs.assetId}`, attrs.filename);
      setTransfer("started");
    } catch {
      setTransfer("failed");
    }
  };
  return (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
      {transfer === "failed" && (
        <p
          role="alert"
          className="flex items-center gap-2 text-label font-medium"
        >
          <CircleAlertIcon
            aria-hidden="true"
            className="size-4 text-destructive"
          />
          Couldn’t download
        </p>
      )}
      <output className="sr-only">
        {transfer === "started" && "Download started"}
      </output>
      <Button
        variant="outline"
        aria-label={`${label} ${attrs.filename}`}
        aria-busy={transfer === "pending"}
        disabled={transfer === "pending" || transfer === "started"}
        focusableWhenDisabled
        className={cn(
          transfer === "started" &&
            "pointer-events-none inset-ring-0 disabled:opacity-100"
        )}
        onClick={() => {
          void download();
        }}
      >
        <Icon
          aria-hidden="true"
          className={cn(transfer === "started" && "text-info")}
        />
        {text}
      </Button>
    </div>
  );
};

// A stored file the browser can't show: what it is, and a way to get it.
export const UnsupportedFile = ({
  attrs,
  origin,
}: {
  attrs: AssetAttributes;
  origin?: string;
}) => {
  const kind = fileKind(attrs.filename);
  return (
    <figure className="w-full overflow-hidden rounded-md border border-border bg-card">
      <PreviewUnavailable filename={attrs.filename} />
      <figcaption className="flex flex-wrap items-center gap-3 border-t border-border p-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-sm bg-accent">
          <FileIcon
            aria-hidden="true"
            className="size-4 text-muted-foreground"
          />
        </span>
        <div className="flex min-w-36 flex-1 flex-col gap-0.5">
          <p className="font-mono text-body-sm/[18px] wrap-anywhere">
            {attrs.filename}
          </p>
          <p className="text-[12px]/[16px] text-muted-foreground">
            {[
              attrs.relativePath,
              kind === "" ? "File" : `${kind} file`,
              formatBytes(attrs.size),
              origin,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <FileTransfer attrs={attrs} />
      </figcaption>
    </figure>
  );
};
