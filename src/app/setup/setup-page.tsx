import * as React from 'react'
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, PartyPopperIcon, PlugIcon, WandSparklesIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import { cn } from 'cn'
import { useNavigate } from '@/features/routing/route-context.ts'
import { useIntegrationsSettings } from '@/app/setup/integrations-catalog.ts'
import { ProvidersStep } from '@/app/setup/components/providers-step.tsx'

type StepId = 'welcome' | 'providers' | 'done'

type Step = {
  id: StepId
  title: string
  subtitle?: string
  icon: React.ElementType
}

// further steps (integrations, plugins, ...) go between 'providers' and 'done'
const STEPS: Step[] = [
  { id: 'welcome', title: 'Welcome to geenii', subtitle: 'Let’s get you set up in a minute.', icon: WandSparklesIcon },
  { id: 'providers', title: 'Connect AI providers', subtitle: 'Pick the model providers you want to use. You can change this later.', icon: PlugIcon },
  { id: 'done', title: 'You’re all set', icon: PartyPopperIcon },
]

const Stepper = ({ current }: { current: number }) => (
  <ol className="flex items-center gap-2">
    {STEPS.map((step, i) => (
      <li key={step.id} className="flex items-center gap-2">
        <span className={cn(
          'flex size-6 items-center justify-center rounded-full border text-xs font-medium',
          i < current && 'border-primary bg-primary text-primary-foreground',
          i === current && 'border-primary text-primary',
          i > current && 'text-muted-foreground',
        )}>
          {i < current ? <CheckIcon size={12} /> : i + 1}
        </span>
        <span className={cn('hidden text-sm sm:inline', i === current ? 'font-medium' : 'text-muted-foreground')}>
          {step.id === 'welcome' ? 'Welcome' : step.id === 'providers' ? 'Providers' : 'Done'}
        </span>
        {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-border sm:w-10" />}
      </li>
    ))}
  </ol>
)

const SetupPage = () => {
  const navigate = useNavigate()
  const { settings, error, loading, saveProvider, removeProvider, completeSetup } = useIntegrationsSettings()
  const [stepIndex, setStepIndex] = React.useState(0)
  const [finishing, setFinishing] = React.useState(false)

  const step = STEPS[stepIndex]
  const Icon = step.icon
  const connectedCount = Object.values(settings?.providers || {}).filter((p) => p.enabled).length

  const next = () => setStepIndex((i) => Math.min(i + 1, STEPS.length - 1))
  const back = () => setStepIndex((i) => Math.max(i - 1, 0))

  const finish = async () => {
    setFinishing(true)
    try {
      await completeSetup()
      navigate('/')
    } finally {
      setFinishing(false)
    }
  }

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex items-center justify-between border-b px-4 py-3 sm:px-8">
        <div className="flex items-center gap-2 font-semibold"><WandSparklesIcon size={18} /> geenii setup</div>
        <Stepper current={stepIndex} />
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-8 sm:py-12">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon size={20} />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{step.title}</h1>
            {step.subtitle && <p className="text-muted-foreground">{step.subtitle}</p>}
          </div>
        </div>

        {error && <p className="text-destructive">Failed to load settings: {error}</p>}
        {loading && <p className="text-muted-foreground">Loading settings…</p>}

        {settings && step.id === 'welcome' && (
          <div className="flex flex-col gap-3 text-muted-foreground">
            <p>geenii runs agents, chats and tools on top of the AI models you choose — local ones like Ollama, or cloud providers like OpenAI and Anthropic.</p>
            <p>This setup walks you through connecting your first providers. Everything can be changed later in the console.</p>
          </div>
        )}

        {settings && step.id === 'providers' && (
          <ProvidersStep settings={settings} onSaveProvider={saveProvider} onRemoveProvider={removeProvider} />
        )}

        {settings && step.id === 'done' && (
          <div className="flex flex-col gap-3 text-muted-foreground">
            <p>
              {connectedCount > 0
                ? `${connectedCount} AI provider${connectedCount === 1 ? ' is' : 's are'} connected.`
                : 'No AI provider is connected yet. You can connect one later in the console.'}
            </p>
          </div>
        )}
      </main>

      <footer className="sticky bottom-0 border-t bg-background/95 px-4 py-3 backdrop-blur sm:px-8">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
          <Button variant="ghost" onClick={back} disabled={stepIndex === 0}><ArrowLeftIcon /> Back</Button>
          {step.id === 'done'
            ? <Button onClick={finish} disabled={finishing || !settings}>{finishing ? 'Finishing…' : 'Get started'} <ArrowRightIcon /></Button>
            : (
              <div className="flex items-center gap-2">
                {step.id === 'providers' && connectedCount === 0 && <Button variant="ghost" onClick={next}>Skip</Button>}
                <Button onClick={next} disabled={!settings || (step.id === 'providers' && connectedCount === 0)}>
                  Continue <ArrowRightIcon />
                </Button>
              </div>
            )}
        </div>
      </footer>
    </div>
  )
}

export default SetupPage
