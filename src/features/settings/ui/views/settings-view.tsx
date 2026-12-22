import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Archive, CircleAlert, File, Folder, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { ZipButton, useZipDownload } from "@/features/export/public";
import type { LibrarySummary } from "@/features/export/schemas";
import { SpaceSwatch } from "@/features/items/public";
import { ZipIllustration } from "@/features/settings/ui/components/zip-illustration";
import { rpcQuery } from "@/lib/orpc/query";

const number = new Intl.NumberFormat("en");

const Page = ({ children }: { children: ReactNode }) => (
  <section data-page="flush" className="px-5 pt-11 pb-12 font-sans">
    <div className="mx-auto w-full max-w-[800px]">
      <p className="text-label text-muted-foreground">Settings</p>
      <h1
        tabIndex={-1}
        className="mt-2 mb-6 text-h1 font-semibold outline-none"
      >
        Export Library
      </h1>
      {children}
    </div>
  </section>
);

const InventoryRow = ({
  icon,
  label,
  count,
}: {
  icon: ReactNode;
  label: string;
  count: number;
}) => (
  <li className="flex min-h-8 items-center border-divider text-[14px] leading-5 not-first:border-t">
    <span className="flex w-[22px] shrink-0 items-center text-muted-foreground [&_svg]:size-3.5">
      {icon}
    </span>
    <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
    <span className="pl-4 font-mono tabular-nums">{number.format(count)}</span>
  </li>
);

const StateCount = ({
  icon,
  label,
  count,
}: {
  icon: ReactNode;
  label: ReactNode;
  count: number;
}) => (
  <li className="flex items-center gap-1.5 text-body-sm leading-5 [&_svg]:size-[13px]">
    {icon}
    {label}
    <span className="font-mono tabular-nums">{number.format(count)}</span>
  </li>
);

const Inventory = ({ summary }: { summary: LibrarySummary }) => {
  const { active, archived, trashed } = summary.items;
  const total = active + archived + trashed;
  return (
    <section aria-labelledby="in-the-zip" className="min-w-0 flex-1">
      <header className="flex items-baseline justify-between gap-4">
        <h2
          id="in-the-zip"
          className="text-[16px] leading-[22px] font-semibold"
        >
          In the ZIP
        </h2>
        <p className="text-body-sm leading-5 font-semibold">
          {number.format(total)} {total === 1 ? "Item" : "Items"}
        </p>
      </header>
      <ul aria-label="Spaces and files" className="mt-3">
        {summary.spaces.map(({ id, name, items }) => (
          <InventoryRow
            key={id}
            icon={<SpaceSwatch path={name} className="size-2" />}
            label={name}
            count={items}
          />
        ))}
        <InventoryRow
          icon={<Folder aria-hidden="true" />}
          label="Collections"
          count={summary.collections}
        />
        <InventoryRow
          icon={<File aria-hidden="true" />}
          label="Original files"
          count={summary.originalFiles}
        />
      </ul>
      <ul
        aria-label="Item states"
        className="mt-3 flex flex-wrap gap-x-[17px] gap-y-1"
      >
        <StateCount
          icon={
            <span
              aria-hidden="true"
              className="size-[7px] rounded-full bg-muted-foreground"
            />
          }
          label="Active"
          count={active}
        />
        <StateCount
          icon={<Archive aria-hidden="true" className="text-info" />}
          label={<span className="text-info">Archived</span>}
          count={archived}
        />
        <StateCount
          icon={<Trash2 aria-hidden="true" className="text-destructive" />}
          label={<span className="text-destructive">Trash</span>}
          count={trashed}
        />
      </ul>
      <p className="mt-4 border-t border-dashed border-border pt-[11px] text-body-sm leading-5 text-muted-foreground">
        Permanently deleted Items are excluded.
      </p>
    </section>
  );
};

export const SettingsView = () => {
  const { data: summary } = useSuspenseQuery(
    rpcQuery.exports.librarySummary.queryOptions()
  );
  const { phase, start } = useZipDownload();
  return (
    <Page>
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex flex-col gap-x-8 gap-y-6 px-[23px] pt-[23px] pb-[26px] sm:flex-row sm:pl-[27px]">
          <div className="w-52 shrink-0">
            <div className="flex h-[152px] items-end justify-center pr-1">
              <ZipIllustration />
            </div>
            <h2 className="mt-[17px] text-[18px] leading-6 font-semibold">
              One ZIP, readable
              <br />
              without the app
            </h2>
            <p className="mt-[13px] text-body-sm leading-5 text-muted-foreground">
              External content stays as Source links.
            </p>
          </div>
          <Inventory summary={summary} />
        </div>
        <footer className="flex min-h-[71px] flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border bg-popover pt-4 pr-[23px] pb-3.5 pl-[27px]">
          {phase === "failed" ? (
            <p
              role="alert"
              className="flex min-w-0 items-center gap-2 text-body-sm text-destructive"
            >
              <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
              Unable to download the Library export. Try again.
            </p>
          ) : (
            <output className="text-body-sm leading-5 text-muted-foreground">
              {phase === "started"
                ? "Download started."
                : "JSON manifest + Markdown + original files"}
              {phase === "preparing" && (
                <span className="sr-only">Preparing ZIP…</span>
              )}
            </output>
          )}
          <ZipButton
            phase={phase}
            label="Export Library"
            className="w-44"
            onStart={() => {
              void start("/api/export", "library-export.zip");
            }}
          />
        </footer>
      </div>
    </Page>
  );
};

export const SettingsLoading = () => (
  <Page>
    <output className="sr-only">Loading Library contents…</output>
    <Skeleton className="h-99 w-full rounded-lg" />
  </Page>
);

export const SettingsError = () => {
  const router = useRouter();
  return (
    <Page>
      <RetryAlert
        message="Unable to load Library contents."
        onRetry={() => {
          void router.invalidate();
        }}
      />
    </Page>
  );
};
