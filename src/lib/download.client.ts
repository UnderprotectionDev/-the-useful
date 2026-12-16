// Fetching first lets a failed download raise the required error toast;
// a plain attachment link would fail silently.
export const downloadOriginal = async (path: string, filename: string) => {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error("Download failed", { cause: response.status });
  }
  const url = URL.createObjectURL(await response.blob());
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
  } finally {
    // The browser consumes the object URL after the click has been dispatched.
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  }
};
