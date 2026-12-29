import type { ItemSuccessorSummary } from "@/features/items/schemas";
import { cn } from "@/lib/utils";

export const SearchSuccessorLine = ({
  id,
  summary: { supersededBy, supersededByCount },
  compact = false,
}: {
  id?: string;
  summary: ItemSuccessorSummary;
  compact?: boolean;
}) => {
  const [first] = supersededBy;
  if (first === undefined) {
    return null;
  }
  return (
    <span
      id={id}
      className={cn(
        "text-body-sm leading-label text-muted-foreground",
        compact ? "flex min-w-0" : "mt-1.5 block wrap-anywhere"
      )}
    >
      <span className={compact ? "truncate" : undefined}>
        Superseded by {first.title}
      </span>
      {supersededByCount > 1 && (
        <span className={compact ? "shrink-0 whitespace-pre" : undefined}>
          {` and ${supersededByCount - 1} more`}
        </span>
      )}
    </span>
  );
};
