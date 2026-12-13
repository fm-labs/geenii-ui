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
import { FlowsList } from '@/app/flows/flows-page.tsx'
import RunsList from '@/app/flows/runs/runs-list.tsx'
import { ServicesView } from '@/app/flows/services/services-page.tsx'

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
