/** Closes the dialog around a button, so buttons in a dialog body can dismiss it without a ref. */
export function closeDialog(button: HTMLElement): void {
  button.closest("dialog")?.close();
}
