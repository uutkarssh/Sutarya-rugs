/**
 * Tiny cross-component flag for unsaved admin form state (client only).
 *
 * The product form sets the flag while dirty; the admin shell's sidebar
 * checks it before navigating away, and the form itself installs a
 * beforeunload listener. Kept as a module singleton — simpler than a
 * context that every admin page would have to thread through.
 */

let dirty = false;

export function setUnsavedChanges(value: boolean): void {
  dirty = value;
}

export function hasUnsavedChanges(): boolean {
  return dirty;
}

/** Convenience guard: true when it is OK to leave, false when the user
 *  declined the confirmation. */
export function confirmLeaveIfUnsaved(message?: string): boolean {
  if (!dirty) return true;
  return window.confirm(message ?? "You have unsaved changes. Leave without saving?");
}
