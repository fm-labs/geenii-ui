import React from 'react'
import CompletionChatPage from '@/app/chat/completion-chat-page.tsx'
import CompletionsPage from '@/app/completion/completions-page.tsx'
import { NotFoundError } from '@/features/errors/not-found-error.tsx'
import AudioPage from '@/app/aiassist/audio-page.tsx'
import ToolsPage from '@/app/tools/tools.page.tsx'
import AgentPage from '@/app/agents/agent-page.tsx'
import XchatDemoPage1 from '@/app/xchat/xchat-demo-page-1.tsx'
import CatalogPage from '@/app/catalog/catalog-page.tsx'
import ConsolePage from '@/app/console/console-page.tsx'
import ConfigurePage from '@/app/console/configure-page.tsx'
import SystemPage from '@/app/console/system-page.tsx'
import LauncherPage from '@/app/launcher/launcher-page.tsx'
import AppPage from '@/app/apps/app-page.tsx'
import ProjectPage from '@/app/projects/project-page.tsx'
import SetupPage from '@/app/setup/setup-page.tsx'
import { mayNavigate } from '@/features/routing/navigation-guard.ts'
import { lazyComponent } from '@/lib/lazy-element.tsx'

// the flow pages (React Flow, dagre, yaml) are loaded when first opened
const FlowsPage = lazyComponent(() => import('@/app/flows/flows-page.tsx').then((m) => m.default))
const FlowViewPage = lazyComponent(() => import('@/app/flows/flow-view-page.tsx').then((m) => m.default))
const FlowEditPage = lazyComponent(() => import('@/app/flows/editor/flow-editor-page.tsx').then((m) => m.FlowEditPage))
const FlowNewPage = lazyComponent(() => import('@/app/flows/editor/flow-editor-page.tsx').then((m) => m.FlowNewPage))
const RunPage = lazyComponent(() => import('@/app/flows/runs/run-page.tsx').then((m) => m.default))
const RunsPage = lazyComponent(() => import('@/app/flows/runs/runs-page.tsx').then((m) => m.default))
const ServicesPage = lazyComponent(() => import('@/app/flows/services/services-page.tsx').then((m) => m.default))
import { Route, RouteContext, RouteMatch } from '@/features/routing/route-context.ts'



const AppRouter = () => {

  //const queryParams = new URLSearchParams(window.location.search);
  //const routeQueryPath = queryParams.get('route');
  const [routePath, setRoutePath] = React.useState<string>(window.location.hash.replace('#', '') || '/')
  //const [routeMatch, setRouteMatch] = React.useState<Route | null>(null)

  console.log('>> AppRouter: current URL', window.location.href)
  //const routePath = window.location.hash.replace('#', '')
  console.log('>> AppRouter: current route path', routePath)

  // the route shown, to return to if it must not be left
  const currentPath = React.useRef(routePath)

  React.useEffect(() => {
    const handleHashChange = () => {
      const newPath = window.location.hash.replace('#', '')
      console.log('>> Hash changed to:', newPath)
      if (newPath === currentPath.current) return
      if (!mayNavigate(newPath)) {
        // not history.back(): it may have been the back button. Doesn't trigger a hashchange
        window.history.pushState(null, '', `#${currentPath.current}`)
        return
      }
      currentPath.current = newPath
      setRoutePath(newPath)
    }

    // Listen for hash changes
    window.addEventListener('hashchange', handleHashChange)

    // Cleanup listener on unmount
    return () => {
      window.removeEventListener('hashchange', handleHashChange)
    }
  }, [])

  const routes = React.useMemo(() => {
    const routes: Route[] = [
      {
        path: '/',
        element: <LauncherPage />,
      },
      {
        path: '/setup',
        element: <SetupPage />,
      },
      {
        path: '/chat',
        element: <CompletionChatPage />,
      },
      {
        path: '/completions',
        element: <CompletionsPage />,
      },
      {
        path: '/agents',
        element: <LauncherPage />,
      },
      {
        path: '/project',
        element: <LauncherPage />,
      },
      {
        path: '/project/:projectId',
        element: <ProjectPage />,
      },
      {
        path: '/agents/:name',
        element: <AgentPage />,
      },
      {
        path: '/agents/:name/:contextId',
        element: <AgentPage />,
      },
      {
        path: '/apps',
        element: <LauncherPage />,
      },
      {
        path: '/launcher/flows',
        element: <LauncherPage />,
      },
      {
        path: '/apps/:appId',
        element: <AppPage />,
      },
      {
        path: '/flows',
        element: <FlowsPage />,
      },
      {
        // before /flows/:name
        path: '/flows/new',
        element: <FlowNewPage />,
      },
      {
        path: '/flows/:name',
        element: <FlowViewPage />,
      },
      {
        path: '/flows/:name/edit',
        element: <FlowEditPage />,
      },
      {
        path: '/flows/:name/runs',
        element: <RunsPage />,
      },
      {
        path: '/flows/:name/runs/:runId',
        element: <RunPage />,
      },
      {
        path: '/flow-runs',
        element: <RunsPage />,
      },
      {
        path: '/flow-services',
        element: <ServicesPage />,
      },
      {
        path: '/audio',
        element: <AudioPage />,
      },
      {
        path: '/console/catalog/:section',
        element: <CatalogPage />,
      },
      {
        path: '/console/configure/:section',
        element: <ConfigurePage />,
      },
      {
        // deep link to one item of a section, e.g. an agent's configuration
        path: '/console/configure/:section/:item',
        element: <ConfigurePage />,
      },
      {
        path: '/console/configure/:section/:item/:action',
        element: <ConfigurePage />,
      },
      {
        path: '/console/system/:section',
        element: <SystemPage />,
      },
      {
        path: '/console/playground/completions',
        element: <CompletionChatPage />,
      },
      {
        path: '/console/playground/tools',
        element: <ToolsPage />,
      },
      {
        path: '/console/playground/xchat',
        element: <XchatDemoPage1 />,
      },
      {
        path: '/console',
        element: <ConsolePage />,
      },
    ]
    return routes
  }, [])

  const parseUrl = (url: string) => {
    const [path, queryString] = url.split('?')
    const queryParams = new URLSearchParams(queryString || '')
    return { path, queryParams }
  }

  const pathToRegex = (path: string) => {
    // split path, replace dynamic segments with regex groups, and join back
    const segments = path.split('/').map(segment => {
      if (segment.startsWith(':')) {
        return '([^/]+)' // capture group for dynamic segment
      }
      return segment
    })
    return new RegExp(`^${segments.join('/')}$`)
  }

  const match: RouteMatch = React.useMemo(() => {
    // parse the routePath to handle query parameters if needed
    const [basePath] = routePath.split('?')
    const routePathToMatch = basePath || routePath
    // Find the first route that matches the current path and map dynamic segments
    for (const route of routes) {
      const regex = pathToRegex(route.path)
      const matchResult = regex.exec(routePathToMatch)
      if (matchResult) {
        const paramValues = matchResult.slice(1) // first element is the full match
        const paramNames = (route.path.match(/:([^/]+)/g) || []).map(name => name.substring(1)) // extract param names
        const params: Record<string, string> = {}
        paramNames.forEach((name, index) => {
          params[name] = paramValues[index]
        })
        console.log('>> Matched route:', route.path, 'with params:', params)

        return {
          location: routePath,
          route: route,
          params: params,
        }
      }
    }
    //return routes.find(v => v.path===routePathToMatch)
    return null
  }, [routePath, routes])

  const currentView: Route = React.useMemo(() => {
    if (match) {
      return match.route
    }
    // Fallback to the first route if no match is found
    //return routes[0];
    return {
      path: 'not-found',
      element: <NotFoundError />,
    }
  }, [match])

  // const currentRoute = React.useMemo(() => {
  //   return {
  //     location: routePath,
  //     route: match
  //   }
  // }, [routePath, match])

  if (!currentView) {
    return <div className="text-center text-red-500">View not found: {routePath}</div>
  }

  return <RouteContext.Provider value={match}>
    {currentView.element}
  </RouteContext.Provider>
}

export default AppRouter
