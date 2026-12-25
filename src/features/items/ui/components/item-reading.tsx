import type { UseQueryResult } from "@tanstack/react-query";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { originalText } from "@/features/items/content/serialization";
import type { ItemDetail } from "@/features/items/schemas";
import { DetailContent } from "@/features/items/ui/components/content/detail-content";
import { ItemGoneFromList } from "@/features/items/ui/components/item-gone";
import { isNotFound } from "@/lib/orpc/errors";
import { cn } from "@/lib/utils";

// Content that is one image and nothing else shows best as that image.
export const isImageOnly = ({ content }: Pick<ItemDetail, "content">) => {
  const blocks = (content.doc.content ?? []).filter(
    (node) => node.type !== "paragraph" || originalText(node).trim() !== ""
  );
  return blocks.length === 1 && blocks[0]?.type === "image";
};

// The whole Content beside a list, so an Item can be read and judged without
// opening its page. Without `detail` it is still loading, or `query` failed.
export const ItemReading = ({
  detail,
  query,
  itemId,
}: {
  detail: ItemDetail | undefined;
  query?: Pick<
    UseQueryResult<ItemDetail>,
    "error" | "isError" | "isFetching" | "refetch"
  >;
  // The Item that `query` reads.
  itemId?: string;
}) => {
  if (itemId !== undefined && isNotFound(query?.error)) {
    return <ItemGoneFromList key={itemId} itemId={itemId} />;
  }
  if (detail === undefined && query?.isError === true) {
    return (
      <RetryAlert
        message="Unable to load this Item’s Content."
        pending={query.isFetching}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }
  if (detail === undefined) {
    return <Skeleton className="h-40 w-full motion-reduce:animate-none" />;
  }
  return (
    <section
      aria-label="Content"
      className={cn(
        "w-full min-w-0 [&_[data-slot=code-block]]:max-w-none",
        // The Item's own title stays the largest text beside it.
        "[&_:is(h1,h2)]:text-title [&_:is(h1,h2)]:font-semibold"
      )}
    >
      {(detail.content.doc.content ?? []).length === 0 ? (
        <p className="text-body text-muted-foreground">No Content yet.</p>
      ) : (
        <DetailContent
          document={detail.content}
          contribution={detail.agentContributions}
          agentDates={{
            created: detail.createdAt,
            revision: detail.agentRevision,
          }}
        />
      )}
    </section>
  );
};
