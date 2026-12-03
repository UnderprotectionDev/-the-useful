import { Link } from "@tanstack/react-router";
import { Folder } from "lucide-react";

import type { CollectionSummary } from "@/features/collections/schemas";

const treeAppearances = {
  plain: {
    list: "space-y-2 border-l pl-4",
    link: "break-words underline-offset-4 hover:underline",
    icon: false,
  },
  card: {
    list: "min-w-0 space-y-1 border-l pl-2",
    link: "flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring",
    icon: true,
  },
} as const;

export const CollectionTree = ({
  collections,
  parentId = null,
  appearance = "plain",
}: {
  collections: CollectionSummary[];
  parentId?: string | null;
  appearance?: keyof typeof treeAppearances;
}) => {
  const styles = treeAppearances[appearance];
  const children = collections.filter((entry) => entry.parentId === parentId);
  if (!children.length) {
    return null;
  }
  return (
    <ul className={styles.list}>
      {children.map((entry) => (
        <li key={entry.id} className="min-w-0">
          <Link
            to="/collections/$collectionId"
            params={{ collectionId: entry.id }}
            className={styles.link}
            activeProps={{ className: "font-semibold underline" }}
          >
            {styles.icon && (
              <Folder aria-hidden="true" className="size-4 shrink-0" />
            )}
            <span className="min-w-0 wrap-break-word">{entry.name}</span>
          </Link>
          <CollectionTree
            collections={collections}
            parentId={entry.id}
            appearance={appearance}
          />
        </li>
      ))}
    </ul>
  );
};
