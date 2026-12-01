import React from 'react'

// Separate from app-router.tsx, which imports the pages that use these hooks: hot reloading would recreate the context

export type Route = {
  path: string;
  element: React.ReactNode;
}

export type RouteMatch = {
  location: string;
  route: Route | null;
  params?: Record<string, string>;
}

export const RouteContext = React.createContext<RouteMatch | null>(null)

export const useRoute = () => {
  const route = React.useContext(RouteContext)
  if (!route) {
    throw new Error('useRoute must be used within a RouteContext.Provider')
  }
  return route
}

export const useNavigate = () => {
  const route = React.useContext(RouteContext)
  if (!route) {
    throw new Error('useNavigate must be used within a RouteContext.Provider')
  }

  const navigate = (path: string) => {
    console.log('>> Navigating to:', path)
    window.location.hash = path // Update the URL hash
    // Trigger a re-render of the AppRouter to match the new path
    const event = new HashChangeEvent('hashchange', {
      newURL: window.location.href,
      oldURL: window.location.href,
    })
    window.dispatchEvent(event)
  }

  return navigate
}
