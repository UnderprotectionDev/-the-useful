export const agentAssetDownloadPath = (itemId: string, assetId: string) =>
  `/api/agent/items/${encodeURIComponent(itemId)}/assets/${encodeURIComponent(assetId)}`;
