import type { Page } from "@playwright/test";

// The editor takes focus one animation frame after a command or a file import;
// a field filled before that loses its text to the editor.
export const settleEditorFocus = async (page: Page) => {
  await page.evaluate(
    async () =>
      // oxlint-disable-next-line promise/avoid-new -- requestAnimationFrame has no promise API.
      await new Promise((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(resolve);
        });
      })
  );
};
