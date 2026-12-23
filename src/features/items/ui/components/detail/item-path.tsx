import type { CSSProperties } from "react";

import { spaceColor } from "@/features/collections/public";
import { cn } from "@/lib/utils";

const spaceName = (path: string) => path.split(" / ")[0] ?? "";

const spaceInk = (path: string): CSSProperties & { "--space-ink": string } => ({
  "--space-ink": spaceColor(spaceName(path)),
});

// Space colour square before a Collection path (Paper 05 meta strip, rows).
export const SpaceSwatch = ({
  path,
  className,
}: {
  path: string;
  className?: string;
}) => (
  <span
    aria-hidden="true"
    style={spaceInk(path)}
    className={cn(
      "size-[7px] shrink-0 rounded-[2px] bg-(--space-ink)",
      className
    )}
  />
);

// "Design / Patterns / Pricing": the whole path in Space colour, or only the
// Space name when `spaceOnly` (Inspector membership rows). The whole
// path is set in the monospaced cut, the Inspector row in the text cut.
export const ItemPath = ({
  path,
  spaceOnly = false,
  className,
}: {
  path: string;
  spaceOnly?: boolean;
  className?: string;
}) => {
  const space = spaceName(path);
  return (
    <span
      style={spaceInk(path)}
      className={cn("min-w-0", !spaceOnly && "font-mono", className)}
    >
      {spaceOnly ? (
        <>
          <span className="space-text">{space}</span>
          {path.slice(space.length)}
        </>
      ) : (
        <span className="space-text">{path}</span>
      )}
    </span>
  );
};
