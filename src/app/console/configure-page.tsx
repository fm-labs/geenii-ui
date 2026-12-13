import React from 'react'
import ConsoleLayout from '@/components/layout/console-layout.tsx'
import { useRoute } from '@/features/routing/route-context.ts'
import { McpServersConsole } from '@/app/console/components/mcp-servers-console.tsx'
import { AgentsSettingsView } from '@/app/console/components/agents-settings-view.tsx'
import { SkillsSettingsView } from '@/app/console/components/skills-settings-view.tsx'
import { ModelsSettingsView } from '@/app/console/components/models-settings-view.tsx'
import Header from '@/components/header.tsx'
import { ProjectsSettingsView } from '@/app/console/components/projects-settings-view.tsx'
import AppsSettings from '@/app/console/components/apps-settings.tsx'
import { lazyComponent } from '@/lib/lazy-element.tsx'

const FlowsList = lazyComponent(() => import('@/app/flows/flows-page.tsx').then((m) => m.FlowsList))
const RunsList = lazyComponent(() => import('@/app/flows/runs/runs-list.tsx').then((m) => m.default))
const ServicesView = lazyComponent(() => import('@/app/flows/services/services-page.tsx').then((m) => m.ServicesView))

const ConfigurePage = () => {
  const { params } = useRoute()
  const section = decodeURIComponent(params?.section || '')

  const getSectionContent = (section: string) => {
    switch (section) {
      case 'models':
        return <ModelsSettingsView />
      case 'agents':
        return <AgentsSettingsView />
      case 'skills':
        return <SkillsSettingsView />
      case 'mcp-servers':
        return <McpServersConsole />
      case 'projects':
        return <ProjectsSettingsView />
      case 'apps':
        return <AppsSettings />
      case 'flows':
        return <FlowsList />
      case 'flow-runs':
        return <RunsList showWaiting />
      case 'flow-services':
        return <ServicesView />
      default:
        return <div>Section {section} not found</div>
    }
  }

  return (
    <ConsoleLayout>
      <Header title={`Manage your ${section}`} />
      {getSectionContent(section)}
    </ConsoleLayout>
  )
}

export default ConfigurePage
