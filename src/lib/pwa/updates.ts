// Pure service-worker update rules. No DOM, no Svelte: the layout feeds in the registration.

/** Minimum gap between two update checks triggered by the page becoming visible. */
export const UPDATE_CHECK_GAP_MS = 10 * 60 * 1000;

/**
 * An update is ready when a new worker is waiting and an old worker still controls the page.
 * A first install has no controller, so it never counts as an update.
 */
export function isUpdateReady(
  reg: { readonly waiting: unknown } | null | undefined,
  hasController: boolean,
): boolean {
  return !!reg?.waiting && hasController;
}

/** True when no check ran yet, or when at least `gapMs` passed since the last one. */
export function shouldCheckForUpdate(
  lastCheckMs: number | null,
  nowMs: number,
  gapMs: number = UPDATE_CHECK_GAP_MS,
): boolean {
  return lastCheckMs === null || nowMs - lastCheckMs >= gapMs;
}
