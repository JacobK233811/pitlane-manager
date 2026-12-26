// Small keyboard helpers shared by focusable rows and tabs, so the same keys
// work in every list and the rules stay easy to test.

/** Enter or Space activates a focused row, as a button would. */
export function isActivateKey(key: string): boolean {
  return key === 'Enter' || key === ' ' || key === 'Spacebar'
}

/**
 * Returns the next tab index for a horizontal tablist, or null when the key
 * is not a tab key. Left and Right wrap around; Home and End jump to the ends.
 */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null
  if (key === 'ArrowRight') return (current + 1) % count
  if (key === 'ArrowLeft') return (current - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}
