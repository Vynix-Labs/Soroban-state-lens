import type { ExplorerSearch } from '../../routes/contracts/$contractId/-validateExplorerSearch'

export function buildExplorerShareUrl(origin: string, pathname: string, search: ExplorerSearch): string {
  const url = new URL(pathname, origin)
  url.search = new URLSearchParams({ keys: search.keys, mode: search.mode }).toString()
  return url.toString()
}
