import { captureTotalFileSizeLimit } from "@/features/assets/schemas";
import type { UploadedAttachment } from "@/features/assets/schemas";
import type { StoredContent } from "@/features/items/schemas";

import type { AgentCreateContent } from "./agent-create-input.server";
import { agentContentDocument } from "./agent-markdown.server";

type StoredAttachment = Extract<StoredContent, { kind: "image" | "file" }>;

// New files belong to the supplied batch; an existing reference must come
// from the Item being revised. Each staged file must be used exactly once.
export const resolveAgentContent = (
  content: AgentCreateContent,
  attachments: UploadedAttachment[],
  current: StoredAttachment[] = []
) => {
  const staged = new Map(
    attachments.map(({ assetId, ...stored }) => [assetId, stored])
  );
  const byId = new Map(
    current.map(({ assetId, ...stored }) => [assetId, stored])
  );
  const entries: StoredContent[] = [];
  const referenced = new Set<string>();
  const paths = new Set<string>();
  let totalSize = 0;
  for (const entry of content) {
    if (entry.kind !== "attachment") {
      entries.push(entry);
      continue;
    }
    const { assetId, alt } = entry;
    const existing = byId.get(assetId);
    const stored = staged.get(assetId) ?? existing;
    if (
      !stored ||
      referenced.has(assetId) ||
      (stored.relativePath !== undefined && paths.has(stored.relativePath))
    ) {
      return null;
    }
    const { kind, filename, size, mediaType, relativePath } = stored;
    entries.push({
      kind,
      assetId,
      filename,
      size,
      mediaType,
      relativePath,
      alt: alt ?? existing?.alt,
    });
    referenced.add(assetId);
    if (relativePath !== undefined) {
      paths.add(relativePath);
    }
    totalSize += size;
  }
  if (
    totalSize > captureTotalFileSizeLimit ||
    attachments.some(({ assetId }) => !referenced.has(assetId))
  ) {
    return null;
  }
  return {
    document: agentContentDocument(entries),
    assetIds: [...referenced],
  };
};
