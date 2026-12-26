// A tiny router: the page is chosen by the part of the address after "#" (so it works from any static host or file).
export type Route = 'simulation' | 'planner' | 'history'

export const ROUTE_HREF: Record<Route, string> = {
  simulation: '#/',
  planner: '#/planificateur',
  history: '#/historique',
}

function read(): Route {
  const path = typeof location === 'undefined' ? '' : location.hash.replace(/^#/, '')
  if (path.startsWith('/historique')) return 'history'
  if (path.startsWith('/planificateur')) return 'planner'
  return 'simulation'
}

class Router {
  current = $state<Route>(read())

  constructor() {
    if (typeof window === 'undefined') return
    window.addEventListener('hashchange', () => {
      this.current = read()
      window.scrollTo(0, 0)
    })
  }

  go(route: Route): void {
    location.hash = ROUTE_HREF[route]
  }
}

export const router = new Router()
