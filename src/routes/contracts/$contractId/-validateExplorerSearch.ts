export interface ExplorerSearch {
  keys: string
  mode: 'demo' | 'live'
}

export function validateExplorerSearch(
  search: Record<string, unknown>,
): ExplorerSearch {
  return {
    keys: typeof search.keys === 'string' ? search.keys : '',
    mode: search.mode === 'demo' ? 'demo' : 'live',
  }
}

export function removeExplorerKey(keys: string, removedKey: string): string {
  return keys
    .split(',')
    .map((key) => key.trim())
    .filter((key) => key !== removedKey)
    .join(',')
}
