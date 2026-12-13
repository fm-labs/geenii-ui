/**
 * Types of the geenii flow API. They mirror the pydantic models of the backend
 * (geenii/flow/flow.py, events.py, interaction.py and server/flow_routes.py).
 */

export type FlowFormat = 'yaml' | 'json' | 'toml'
export type FlowSourceKind = 'user' | 'project'

export type RetrySpec = {
  attempts?: number
  delay?: number
  backoff?: number
  max_delay?: number | null
}

export type FlowStepSpec = {
  id: string
  processor: string
  name?: string | null
  description?: string | null
  config?: Record<string, any>
  on_error?: 'stop' | 'continue'
  depends_on?: string[] | string
  timeout?: number | null
  pause_before?: boolean
  when?: any
  retry?: RetrySpec | number | null
  foreach?: any
}

export type FlowEdgeSpec = { from_step: string, to_step: string } | [string, string]

export type ToolRules = { allow?: string[], ask?: string[], deny?: string[] }

export type ServiceSpec = {
  type?: string | null
  description?: string | null
  config?: Record<string, any>
  env?: Record<string, string | null>
  secrets?: Record<string, { from?: string, name?: string | null } | null>
}

export type TriggerSpec = {
  id?: string | null
  enabled?: boolean
  cron?: string | null
  webhook?: boolean
  secret?: string | null
  watch?: string[] | string | null
  interval?: number
  input?: any
  vars?: Record<string, any>
  env?: Record<string, string>
}

export type NodePosition = { x: number, y: number }

/** The top level of a flow file */
export type FlowDefinition = {
  name?: string | null
  description?: string | null
  version?: string | null
  inputs?: Record<string, any> | null
  output?: any
  vars?: Record<string, any> | null
  env?: Record<string, string | null> | null
  secrets?: Record<string, any> | null
  services?: Record<string, ServiceSpec | null> | null
  policy?: { tools?: ToolRules } | null
  max_workers?: number
  fail_fast?: boolean
  edges?: FlowEdgeSpec[] | null
  steps?: FlowStepSpec[] | null
  triggers?: TriggerSpec[] | null
  /** Editor data: node positions by step id */
  layout?: Record<string, NodePosition> | null
}

export type Diagnostic = {
  severity: 'error' | 'warning'
  message: string
  step_id?: string | null
  /** Dotted path in the definition, e.g. "steps.2.config.url" */
  path?: string | null
}

export type StepStatus = 'success' | 'failed' | 'aborted' | 'skipped' | 'cancelled' | 'waiting' | 'pending' | 'running'
export type RunStatus = 'queued' | 'running' | 'waiting' | 'success' | 'failed' | 'aborted' | 'cancelled'

export const FINISHED_RUN_STATUSES: RunStatus[] = ['success', 'failed', 'aborted', 'cancelled']

export type RunSummary = {
  run_id: string
  flow: string | null
  status: RunStatus
  started_at: string
  updated_at: string
  finished_at: string | null
  duration: number | null
  error: string | null
  pending_interactions: string[]
  parent_run_id: string | null
  trigger: { type: string, id?: string } | null
  flow_path: string | null
}

/** An entry of GET /flows */
export type FlowInfo = {
  name: string
  title?: string | null
  path: string
  source: FlowSourceKind
  format: FlowFormat
  description: string | null
  steps: number | null
  triggers: string[]
  error: string | null
  last_run: RunSummary | null
}

/** GET /flows/{name} */
export type FlowFile = {
  name: string
  path: string
  source: FlowSourceKind
  format: FlowFormat
  text: string
  version: string
  definition: FlowDefinition | null
  diagnostics: Diagnostic[]
  order: string[]
}

export type ValidateResult = {
  valid: boolean
  diagnostics: Diagnostic[]
  order: string[]
}

export type JsonSchema = Record<string, any>

export type ProcessorInfo = {
  name: string
  title: string
  description: string
  category: string | null
  icon: string | null
  aliases: string[]
  config_schema: JsonSchema | null
  output_schema: JsonSchema | null
}

export type ServiceTypeInfo = {
  name: string
  title: string
  description: string
  category: string | null
  icon: string | null
  thread_safe: boolean
  config_schema: JsonSchema | null
  methods: Record<string, { description: string, parameters: string[] }>
}

export type SharedServiceInfo = {
  id: string
  path: string
  source: FlowSourceKind
  type: string | null
  description: string | null
  error: string | null
  /** Names of the flows that use the service */
  used_by: string[]
  /** Secret name -> whether it is set (in the server's environment) */
  secrets: Record<string, boolean>
}

export type FlowServices = {
  types: ServiceTypeInfo[]
  definitions: SharedServiceInfo[]
}

/** GET /flow-services/{id} */
export type SharedServiceFile = {
  id: string
  path: string
  source: FlowSourceKind
  text: string
  version: string
  definition: ServiceSpec | null
  error: string | null
  secrets: Record<string, boolean>
}

export type InteractionKind = 'approve' | 'choice' | 'input' | 'form'

export type Interaction = {
  /** "<step_id>:<key>" */
  id: string
  kind: InteractionKind
  prompt: string
  choices?: string[] | null
  schema?: JsonSchema | null
  default?: any
  /** Seconds a blocking step waits for the answer */
  timeout?: number | null
  secret?: boolean
  step_id?: string | null
  /** Tool approvals: the call */
  tool?: { name: string, arguments: any } | null
}

export type StepResult = {
  step_id: string
  status: StepStatus
  output?: any
  error?: string | null
  duration: number
  attempt?: number | null
  started_at?: string | null
  finished_at?: string | null
  waiting_for?: string | null
  cause?: string | null
}

/** GET /flow-runs/{id} */
export type FlowSnapshot = {
  context_id: string
  flow: FlowDefinition
  input: any
  status: RunStatus
  started_at: string
  updated_at: string
  finished_at: string | null
  steps: StepResult[]
  running: string[]
  pending: string[]
  flow_name: string | null
  flow_version: string | null
  flow_path: string | null
  owner: string | null
  parent_run_id: string | null
  vars: Record<string, any>
  env: Record<string, string | null>
  env_overrides: Record<string, string>
  breakpoints: string[]
  interactions: Interaction[]
  answers: Record<string, any>
  attempts: Record<string, number>
  output: any
  error: string | null
  pid: number | null
  trigger: Record<string, any> | null
}

/** GET /flow-runs/{id}/steps/{step} */
export type RunStepDetail = {
  step_id: string
  spec: FlowStepSpec
  status: StepStatus
  result: StepResult | null
  /** The resolved config of the last attempt (secrets masked) */
  config: Record<string, any> | null
  attempts: number
  events: FlowEvent[]
}

export type FlowEvent = {
  seq: number
  ts: string
  run_id: string
  type: string
  step_id?: string | null
  attempt?: number | null
  parent_run_id?: string | null
  data?: any
}

/** A run's event stream ends with one of these (until the run is resumed) */
export const END_EVENT_TYPES = ['run.finished', 'run.waiting']

export type RunRequest = {
  input?: any
  vars?: Record<string, any>
  env?: Record<string, string>
  breakpoints?: string[]
  max_workers?: number | null
  run_id?: string | null
}

export type AnswerResult = {
  run_id: string
  interaction_id: string
  result: 'resumed' | 'delivered' | 'answered' | string
  [key: string]: any
}

export type FlowRunnerStatus = {
  active: any[]
  queued: any[]
  triggers: any[]
  [key: string]: any
}
