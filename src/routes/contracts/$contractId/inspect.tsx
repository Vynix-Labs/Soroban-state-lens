import { Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { dedupeExplorerKeys } from './-validateExplorerSearch'
import { validateContractRouteParam } from './-validateContractRouteParam'

export const Route = createFileRoute('/contracts/$contractId/inspect')({
  component: InspectLayoutRoute,
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    keys?: string
    mode?: 'demo' | 'live'
  } => ({
    ...(typeof search.keys === 'string'
      ? { keys: dedupeExplorerKeys(search.keys) }
      : {}),
    ...(search.mode === 'demo' || search.mode === 'live'
      ? { mode: search.mode }
      : {}),
  }),
  beforeLoad: ({ params }) => {
    const result = validateContractRouteParam(params.contractId)
    if (!result.ok) {
      throw redirect({ to: '/' })
    }
    return {
      normalizedContractId: result.contractId,
    }
  },
})

function InspectLayoutRoute() {
  return <Outlet />
}
