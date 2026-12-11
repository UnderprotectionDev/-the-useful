export const dialogSelector =
  "[role='dialog']:not([data-slot='toast']), [role='alertdialog'], dialog[open]";
export const closingDialogSelector =
  "[role='dialog'][data-closed], [role='dialog'][data-ending-style], [role='alertdialog'][data-closed], [role='alertdialog'][data-ending-style]";

export const hasActiveDialog = () =>
  [...document.querySelectorAll(dialogSelector)].some(
    (dialog) => !dialog.matches(closingDialogSelector)
  );
