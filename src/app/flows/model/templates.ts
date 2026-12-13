/** Built-in templates for new flows; `{{name}}` is replaced with the flow name */
export type FlowTemplate = { id: string, title: string, description: string, text: string }

export const FLOW_TEMPLATES: FlowTemplate[] = [
  {
    id: 'blank',
    title: 'Blank',
    description: 'An empty flow',
    text: `name: {{name}}
description: ""
steps: []
`,
  },
  {
    id: 'http-transform',
    title: 'Fetch and transform',
    description: 'Read a URL, pick fields and write them to a file',
    text: `name: {{name}}
description: Fetch JSON from a URL and save a part of it

inputs:
  type: object
  properties:
    url: {type: string, default: "https://httpbingo.org/json"}
  required: [url]

steps:
  - id: fetch
    processor: http_request
    config:
      url: \${input.url}

  - id: pick
    processor: transform
    depends_on: [fetch]
    config:
      value:
        status: \${fetch.status}
        body: \${fetch.data}

  - id: save
    processor: write_file
    depends_on: [pick]
    config:
      path: out/{{name}}.json
      content: \${pick}
      format: json
      mkdirs: true

output: \${pick}
`,
  },
  {
    id: 'approve-command',
    title: 'Ask, then run a command',
    description: 'Ask for approval before running a shell command',
    text: `name: {{name}}
description: Run a command after the user approved it

vars:
  command: [echo, "hello"]

steps:
  - id: confirm
    processor: interaction
    config:
      kind: approve
      prompt: Run the command?

  - id: run
    processor: execute_command
    depends_on: [confirm]
    when: \${confirm}
    config:
      command: \${vars.command}

output: \${run.stdout}
`,
  },
  {
    id: 'llm-summary',
    title: 'Summarize with an LLM',
    description: 'Read a file and summarize it with a language model',
    text: `name: {{name}}
description: Summarize a text file

inputs:
  type: object
  properties:
    path: {type: string}
  required: [path]

steps:
  - id: read
    processor: read_file
    config:
      path: \${input.path}

  - id: summarize
    processor: llm
    depends_on: [read]
    config:
      system: You write short, factual summaries.
      prompt: "Summarize:\\n\\n\${read.text}"

output: \${summarize.text}
`,
  },
]

export const templateText = (template: FlowTemplate, name: string) => template.text.split('{{name}}').join(name)
