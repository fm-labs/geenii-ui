import React from 'react'
import MainLayout from '@/components/layout/main-layout.tsx'
import MainContent from '@/components/layout/main-content.tsx'
import Header from '@/components/header.tsx'
import { Button } from '@/components/ui/button.tsx'
import { ArrowLeftIcon } from 'lucide-react'
import { useRoute } from '@/features/routing/route-context.ts'
import RunsList from './runs-list.tsx'

/** Runs of one flow (/flows/:name/runs) or of all flows (/flow-runs, ?status=waiting) */
const RunsPage = () => {
  const route = useRoute()
  const name = route.params?.name ? decodeURIComponent(route.params.name) : undefined
  const query = new URLSearchParams(route.location.split('?')[1] ?? '')
  const status = query.get('status') ?? ''
  return (
    <MainLayout>
      <MainContent>
        <Header title={name ? `Runs of ${name}` : 'Flow runs'}
                subtitle={name ? undefined : 'The runs of all flows. Waiting runs come first.'}>
          <Button variant={'outline'} asChild>
            <a href={name ? `#/flows/${encodeURIComponent(name)}` : '#/flows'}><ArrowLeftIcon />{name ? 'Flow' : 'Flows'}</a>
          </Button>
        </Header>
        <RunsList flow={name} initialFilter={status} showWaiting={!name} />
      </MainContent>
    </MainLayout>
  )
}

export default RunsPage
