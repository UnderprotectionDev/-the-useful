import { Link } from "lucide-react";
import { useState } from "react";

import type { PackageCopy } from "@/features/export/package-tree";
import type { PackageItem } from "@/features/export/schemas";
import { cn } from "@/lib/utils";

import { CodeMinimap } from "./code-minimap";

const Cover = ({ item }: { item: PackageItem }) => {
  const [failed, setFailed] = useState(false);
  if (item.previewAssetId !== null && !failed) {
    return (
      <img
        alt={item.title}
        loading="lazy"
        src={`/api/assets/${item.previewAssetId}?view=thumbnail`}
        className="size-full object-contain"
        onError={() => {
          setFailed(true);
        }}
      />
    );
  }
  if (item.preview.code !== null) {
    return (
      <>
        <CodeMinimap code={item.preview.code} className="mx-auto size-16" />
        <span className="sr-only">{item.title}</span>
      </>
    );
  }
  return (
    <span className="flex size-full flex-col gap-[3px] p-2 text-left">
      <span className="text-[7px] leading-[9px] text-muted-foreground">
        {item.itemType ?? "Item"}
      </span>
      <span className="line-clamp-3 text-[9px] leading-[11px] font-semibold wrap-anywhere">
        {item.title}
      </span>
    </span>
  );
};

// The Items filed directly in one folder, as small covers.
export const PackageCovers = ({
  name,
  copies,
  shared,
  inspectedId,
  onInspect,
}: {
  name: string;
  copies: PackageCopy[];
  shared: ReadonlySet<string>;
  inspectedId?: string;
  onInspect: (value: string) => void;
}) => (
  <section aria-label={`Directly in ${name}`} className="shrink-0 pt-4">
    <h4 className="text-body-sm leading-5 font-semibold wrap-anywhere">
      Directly in {name}
    </h4>
    <ul className="-mx-1 flex scrollbar-none gap-2 overflow-x-auto px-1 pt-2 pb-1">
      {copies.map(({ value, item }) => (
        <li key={value} className="shrink-0">
          <button
            type="button"
            title={item.title}
            aria-pressed={item.id === inspectedId}
            className={cn(
              "relative block h-16 w-23 overflow-hidden rounded-sm bg-card outline-none after:absolute after:inset-0 after:rounded-sm after:inset-ring-1 after:inset-ring-divider hover:after:inset-ring-input focus-visible:focus-ring aria-pressed:ring-1 aria-pressed:ring-(--space-ink) aria-pressed:after:inset-ring-0",
              item.previewAssetId === null &&
                item.preview.code !== null &&
                "bg-code"
            )}
            onClick={() => {
              onInspect(value);
            }}
          >
            <Cover item={item} />
            {shared.has(item.id) && (
              <span className="absolute top-1 right-1 grid size-4 place-items-center rounded-xs bg-popover text-(--space-ink)">
                <Link aria-hidden="true" className="size-2.5 stroke-[2.4]" />
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  </section>
);
