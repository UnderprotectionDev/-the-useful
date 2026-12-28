// Moves the focus to the first field a refused submit marked. Forms disable
// their fields while submitting, so it waits for the next frame.
export const focusFirstInvalid = () => {
  requestAnimationFrame(() => {
    document
      .querySelector<HTMLElement>('[role="dialog"] form [aria-invalid="true"]')
      ?.focus();
  });
};
