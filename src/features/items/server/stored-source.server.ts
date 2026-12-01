import { itemSource } from "@/db/schema/items";

export const storedSourceFields = {
  url: itemSource.url,
  project: itemSource.project,
  commit: itemSource.commit,
  document: itemSource.document,
  metadata: itemSource.metadata,
};

export const serializeStoredSource = ({
  project,
  commit,
  document,
  ...source
}: Pick<typeof itemSource.$inferSelect, keyof typeof storedSourceFields>) => ({
  ...source,
  ...(project === null ? {} : { project }),
  ...(commit === null ? {} : { commit }),
  ...(document === null ? {} : { document }),
});
