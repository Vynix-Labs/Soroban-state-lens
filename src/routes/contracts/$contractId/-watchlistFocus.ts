export function nextWatchlistFocusKey(keys: Array<string>, removed: string): string | null {
  const index = keys.indexOf(removed)
  if (index < 0) return null
  return keys.at(index + 1) ?? (index > 0 ? keys.at(index - 1) : null) ?? null
}
