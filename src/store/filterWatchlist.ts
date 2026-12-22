export function filterWatchlist<T extends { keyPath: string; label?: string }>(items: Array<T>, query: string): Array<T> {
  const term = query.trim().toLowerCase()
  if (!term) return items
  return items.filter((item) => item.keyPath.toLowerCase().includes(term) || item.label?.toLowerCase().includes(term))
}
