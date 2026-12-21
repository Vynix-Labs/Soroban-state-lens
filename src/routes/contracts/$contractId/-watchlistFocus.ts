export function nextWatchlistFocusKey(keys: Array<string>, removed: string): string | null {
  const index = keys.indexOf(removed)
  if (index < 0) return null
  return keys[index + 1] ?? keys[index - 1] ?? null
}
