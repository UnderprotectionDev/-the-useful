import { useQuery } from "@tanstack/react-query";
import { createClientOnlyFn } from "@tanstack/react-start";

const loadText = createClientOnlyFn(
  async (assetId: string, signal: AbortSignal) => {
    const { readOriginalText } = await import("./original-text.client");
    return await readOriginalText(assetId, signal);
  }
);

const storedFileTextOptions = (assetId: string, enabled: boolean) => ({
  queryKey: ["original-file-text", assetId],
  enabled,
  staleTime: Infinity,
  retry: false as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) =>
    await loadText(assetId, signal),
});

export const useStoredFileText = (assetId: string, enabled: boolean) =>
  useQuery(storedFileTextOptions(assetId, enabled));

export const useOriginalFileText = (assetId: string, enabled: boolean) =>
  useQuery({
    ...storedFileTextOptions(assetId, enabled),
    select: ({ text }) => text,
  });
