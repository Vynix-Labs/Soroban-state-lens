import { expect, it } from 'vitest'
import { resetStore, useLensStore } from '../../store/lensStore'

it('restores the original pin timestamp without duplicating it', () => {
  resetStore()
  const state = useLensStore.getState()
  state.addToWatchlist('contract', 'key')
  const item = useLensStore.getState().getWatchlistForContract('contract')[0]
  state.removeFromWatchlist('contract', 'key')
  state.restoreWatchlistItem(item)
  state.restoreWatchlistItem(item)
  expect(useLensStore.getState().getWatchlistForContract('contract')).toEqual([item])
})
