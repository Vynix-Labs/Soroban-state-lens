export const MAX_WATCHLIST_LABEL_LENGTH = 60

export function normalizeWatchlistLabel(value: string): string | undefined {
  return value.trim().slice(0, MAX_WATCHLIST_LABEL_LENGTH).trim() || undefined
}
