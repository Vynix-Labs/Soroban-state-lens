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

export function dedupeExplorerKeys(value: string): string {
  const seen = new Set<string>()
  return value
    .split(',')
    .map((key) => key.trim())
    .filter((key) => key.length > 0)
    .filter((key) => {
      if (seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    })
    .join(',')
}

export function addExplorerKey(keys: ReadonlyArray<string>, key: string, limit: number): string | null {
  const unique = [...new Set([...keys, key])]
  return unique.length > limit ? null : unique.join(',')
}
