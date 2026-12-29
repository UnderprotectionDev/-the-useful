import { cn } from "@/lib/utils";

export const SearchSuccessorLine = ({
  id,
  title,
  count,
  compact = false,
}: {
  id?: string;
  title: string;
  count: number;
  compact?: boolean;
}) => (
  <span
    id={id}
    className={cn(
      "text-body-sm leading-label text-muted-foreground",
      compact ? "flex min-w-0" : "mt-1.5 block wrap-anywhere"
    )}
  >
    <span className={compact ? "truncate" : undefined}>
      Superseded by {title}
    </span>
    {count > 1 && (
      <span className={compact ? "shrink-0 whitespace-pre" : undefined}>
        {` and ${count - 1} more`}
      </span>
    )}
  </span>
);
