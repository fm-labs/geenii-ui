# Flow UI: development plan

Status: implemented, 2026-12-13 (see "Progress" at the end). Backend plan: `geenii/FLOWPLAN.md` (branch `feat-flow`).

Scope: a complete rework of the flows UI, wired to the geenii flow API.

1. **Rendering:** show any flow as a graph.
2. **Creating and editing:** build and change flows in the graph, a form
   inspector and the YAML source. Processors and services come from the
   server.
3. **Running:** start runs on the server, render their live state, and
   answer user interactions.

---

## Starting point (before this plan)

- `src/app/flows/` was a prototype that isn't connected to the backend:
  - `flows-page.tsx` loads `data/example-flow1.json`.
  - `flowgraph-*` is a hand-written canvas: a fixed 3000×3000 px div,
    without zoom, pan, minimap or layout.
  - Its data model (nodes with `type input/processing/output`, ports,
    `from_node/from_port`) doesn't match the backend's: steps with a
    `processor`, `config` and `depends_on`, no ports, where a step's input is
    its predecessors' output.
  - Save means "download JSON".
- The route `/flows` and the header link exist behind
  `FEATURE_FLOWS_ENABLED`.
- Useful pieces elsewhere:
  - `readNdjson` in `components/xchat/backends/agent-backend.ts`
  - The interaction dialog pattern: `chat-interaction-dialog.tsx`
  - rjsf forms (`@rjsf/shadcn`, `components/form/schema-form-dialog.tsx`)
  - `json-view.tsx`
  - The `terminal` widget and `process-output.tsx` (stdout)
  - `projects/text-editor.tsx` (code editor with highlighting)
  - `ApiContext.fetchJson` with Problem errors

**Decision: replace the prototype.** The canvas, its types and the example
JSON go. The page and route stay.

---

## Architecture

```
src/app/flows/
  api/
    flow-api.ts            # typed client: flows, processors, services, runs, interactions
    flow-types.ts          # FlowDefinition, FlowStepSpec, ProcessorInfo, ServiceInfo,
                           # FlowRun, FlowEvent, Interaction (mirror the pydantic models)
    use-flow-queries.ts    # hooks: useFlows, useFlow, useProcessors, useServices, useRuns
  model/
    flow-document.ts       # editable flow: YAML Document (comments kept) + derived graph
    flow-graph.ts          # FlowDefinition -> nodes/edges (depends_on + edges + references)
    flow-layout.ts         # auto-layout (dagre), merged with saved positions
    references.ts          # parse ${...} refs, autocomplete candidates
  graph/
    flow-graph-view.tsx    # React Flow canvas (read-only, edit and run modes)
    step-node.tsx          # node: id, processor icon/name, status badge, duration
    flow-edges.tsx         # dependency edges and dashed "reference" edges
  editor/
    flow-editor-page.tsx   # graph | inspector | YAML, toolbar (validate, save, run)
    processor-palette.tsx  # from GET /flow-processors, searchable, drag onto the canvas
    step-inspector.tsx     # id, processor, depends_on, on_error, timeout, config form
    config-form.tsx        # rjsf from the processor's config schema + expression fields
    flow-settings.tsx      # name, description, inputs, output, vars, env, secrets, services, policy
    yaml-source.tsx        # source view, synced with the document
    diagnostics.tsx        # validation errors/warnings, linked to steps and fields
  runs/
    run-start-dialog.tsx   # input form (from flow.inputs), vars/env overrides, breakpoints
    run-page.tsx           # graph with live status + side panel + event log
    use-flow-run.ts        # event stream -> RunState reducer, reconnects from last seq
    run-reducer.ts         # FlowEvent -> RunState (pure, unit-testable)
    run-timeline.tsx       # trace: one bar per step attempt (from events)
    run-event-log.tsx      # filterable event list, stdout/stderr as terminal
    step-run-panel.tsx     # resolved config, output, error/traceback, events of one step
    runs-list.tsx          # runs of a flow / of the user, status filter
  interactions/
    interaction-card.tsx   # approve / choice / input / form (rjsf) / tool approval
    pending-interactions.tsx
  services/
    services-page.tsx      # shared services: list, create, edit (forms from service schemas)
  flows-page.tsx           # list of flows
src/lib/ndjson.ts          # readNdjson moved here from agent-backend.ts (shared)
```

### Libraries

Added 2026-12-13: `@xyflow/react` 13.1, `@dagrejs/dagre` 3.1, `yaml` 2.9.

| need | proposal | why |
|------|----------|-----|
| Graph canvas | `@xyflow/react` (React Flow, MIT) | pan/zoom, minimap, selection, custom nodes, edge drag & drop. Rewriting that by hand is where the prototype stalled. |
| Auto-layout | `@dagrejs/dagre` | small and synchronous, good for DAGs. `elkjs` if dagre's layouts aren't good enough. |
| YAML | `yaml` (eemeli/yaml) | Document API keeps comments and key order when editing hand-written flow files. |
| Forms | `@rjsf/shadcn` (already there) | processor/service config and interaction forms from JSON schemas. |
| Data fetching | plain hooks on `ApiContext.fetchJson` (as the rest of the app) | no new dependency. Revisit if caching becomes a pain. |

### Data model and source of truth

- **The server is the source of truth** for validation and execution. The
  UI never runs or validates flows itself, apart from instant checks like
  duplicate ids and cycles while editing. It calls
  `POST /flows/validate` (debounced, ~500 ms) and shows the diagnostics.
- **The editable document is the YAML text** (`yaml` Document). Graph and
  form edits are applied to the document, so comments and formatting the
  user wrote survive a save. The graph and inspector are derived from it.
  Saving sends the source text.
- **Edges:** the editor writes `depends_on` (readable YAML). Explicit
  `edges:` from a file are shown, and editing one turns it into a
  `depends_on` entry.
- **References:** `${step.field}` references in a config are drawn as
  dashed edges. A reference without a dependency is marked with the
  warning from validation, plus a one-click fix: "add to depends_on".
- **Layout:** auto-layout (left to right) by default. When the user moves
  a node, positions are saved in the flow file under a top-level `layout:`
  key (`layout: {step_id: {x, y}}`). This needs the backend to accept that
  key (see "Backend requirements").

---

## Phase 1: API client and read-only rendering

- [x] `flow-types.ts` + `flow-api.ts` for the configure routes
      (`/flows`, `/flows/{name}`, `/flows/validate`, `/flow-processors`,
      `/flow-services`, `/services`).
- [x] Move `readNdjson` to `src/lib/ndjson.ts`; `agent-backend.ts`
      imports it.
- [x] **Flows list** (`/flows`): name, description, number of steps, source
      (user / project), last run status and time. Actions: open, run,
      duplicate, delete, new.
- [x] **Flow view** (`/flows/:name`): React Flow graph, read-only:
  - A node shows the step id, processor (icon + type name) and the
    `on_error: continue` / `pause_before` / `when` markers.
  - Edges show dependencies; reference edges are dashed.
  - Auto-layout, fit to view, minimap, direction toggle (LR/TB).
  - Selecting a node opens a side panel with the step's config (read-only).
  - Diagnostics from validation are shown on nodes (error/warning badge)
    and in a list.
- [x] Remove the prototype (`flowgraph-*`, `data/example-flow*.json`). Done 2026-12-13; `flows-page.tsx` is a placeholder until this phase.

## Phase 2: runs

Depends on the backend run routes and the daemon runner (backend Phases 2–5).

- [x] **Start dialog:** a form from the flow's `inputs` schema (rjsf; a JSON
      field when there's no schema), plus `vars` overrides (prefilled with
      the defaults), `env` overrides, and breakpoints (choose steps).
      `POST /flows/{name}/runs` with `Accept: application/x-ndjson`, then go
      to the run page, which takes over the stream.
- [x] **`useFlowRun(runId)`:**
  - Loads `GET /flow-runs/{id}` (snapshot), then streams
    `GET /flow-runs/{id}/events?after=<seq>`.
  - Events go through `runReducer` into `RunState`: step statuses, attempts,
    timings, outputs on demand, pending interactions, warnings, and the
    run's status and output.
  - The stream ends on `run.finished` or `run.waiting`. On a network
    error it reconnects with backoff from the last `seq`, so a reload or
    a sleeping laptop loses nothing.
  - `run-reducer.ts` is pure, so it can be unit-tested with recorded event
    logs. Add a test runner (`vitest`) for it.
- [x] **Run page** (`/flows/:name/runs/:runId`):
  - The graph in run mode:
    - Node colour and icon show status: pending (grey), running (pulsing
      blue), success (green), failed (red), skipped (striped), waiting
      (amber, with a hand icon), cancelled.
    - Each node shows its duration, and the attempt number when retried.
    - The edges into a running step are animated.
  - Header: run id, status, started/duration, actions (cancel, resume,
    re-run with the same input, delete).
  - Side panel for the selected step:
    - The resolved config (redacted, as the server sends it).
    - The output in `json-view`, fetched lazily.
    - Errors with a collapsible traceback.
    - The step's events, with stdout/stderr in a terminal-style view.
  - Bottom tabs:
    - **Events:** all events, filter by step and type, follow mode.
    - **Timeline:** a bar per step attempt, gaps visible, parallel steps
      on separate rows.
    - **Output:** the flow output.
- [x] **Runs list:** per flow (`/flows/:name/runs`) and for all flows
      (`/flow-runs`), with status filters. Waiting runs come first.

## Phase 3: user interactions

- [x] **`interaction-card.tsx`** renders an `Interaction` by `kind`:
  - `approve`: prompt + Approve / Reject.
  - `choice`: buttons, or a select for many choices.
  - `input`: a text field, or a typed field from `schema`.
  - `form`: an rjsf form from `schema`, with `default` prefilled.
  - Tool approval (from an `ask` policy rule): the tool name and arguments
    (`JsonBlock`, as in `chat-interaction-dialog.tsx`), with Approve /
    Reject.
  - `secret: true` uses a password-type input, and the answer is never
    shown again.
  - Timeout countdown when the interaction has one.
- [x] Where they show up:
  - On the run page, as a panel next to the waiting node, and as a
    banner when the node is off-screen.
  - In a **"Waiting for you" list** (`/flow-runs?status=waiting`).
  - As an entry in the message inbox (`message-inbox.tsx`) when
    `FEATURE_MESSAGE_INBOX_ENABLED` is on. Clicking it opens the run.
- [x] Answering: `POST /flow-runs/{id}/interactions/{iid}` with the
      streaming `Accept`. The answer's response is the continuation stream,
      and `useFlowRun` attaches to it. If that fails, it falls back to
      re-reading from the last `seq`.
- [x] Generalize the shared parts of `chat-interaction-dialog.tsx`, so chat
      and flows render tool approvals the same way.

## Phase 4: creating and editing

- [x] **Editor page** (`/flows/new`, `/flows/:name/edit`): the graph, with
      a palette on the left, an inspector on the right, and a toggle between
      the graph and the YAML source (or a split view).
- [x] **Processor palette** from `GET /flow-processors`: grouped by category,
      searchable, with each processor's description. Drag a processor onto
      the canvas to add a step (with a generated id like `read_http_1`).
      Dropping it on an edge inserts it between the two steps.
- [x] **Connecting:** drag from one node's handle to another to add a
      `depends_on` entry. Select an edge and press Delete to remove it.
      Cycles are refused right away, with a message.
- [x] **Step inspector:**
  - Id (rename updates `depends_on` and `${id...}` references everywhere,
    with a confirmation listing them).
  - Processor (changing it keeps the config keys that still fit).
  - `depends_on`, `on_error`, `timeout`, `retry`, `when`, `pause_before`.
  - Config via `config-form.tsx`.
- [x] **Config form with expressions:** config schemas are typed (a
      `timeout` is a number), but any value may be `${...}`. Each field
      gets a toggle between "value" (the normal rjsf widget) and
      "expression" (a text field with autocomplete):
  - Autocomplete offers `input`, `vars.*`, `env.*` (declared),
    `secrets.*`, `services.<id>.*`, and the step ids this step depends
    on, directly or indirectly.
  - After a step id, it offers that step's output fields, from the
    processor's output schema.
  - The form is validated against a schema where every leaf also accepts
    a `${...}` string. The UI derives that schema; the server's validation
    has the last word.
- [x] **Flow settings panel:** name, description, `inputs` (a small schema
      builder: name, type, required, default), `output` (an expression
      field), `vars`, `env` (declared names and defaults), `secrets`
      (names only, never values), `services` (pick shared services or
      define inline ones), `policy` (allow/ask/deny lists with tool name
      autocomplete), `max_workers`, `fail_fast`.
- [x] **YAML source view:** `text-editor.tsx` with YAML highlighting.
      Edits there re-parse the document. While the YAML is invalid, the
      graph keeps showing the last valid state, with a parse error banner.
- [x] **Validation:** debounced `POST /flows/validate`. Diagnostics are
      linked to steps and fields: clicking one selects the node and
      focuses the field.
- [x] **Saving:** `PUT /flows/{name}` with the YAML source and the version
      (ETag) it was loaded with. On a conflict (412), offer to reload or
      overwrite. Ask before leaving with unsaved changes (the existing
      `navigation-guard.ts`). Undo/redo through document snapshots
      (Cmd+Z / Shift+Cmd+Z).
- [x] **Run from the editor:** save, then start. With unsaved changes, the
      Run button offers "Save and run". No draft runs of unsaved flows.
- [x] **New flow:** blank, from a template (a few built-in examples), or
      import a YAML/JSON file. Export downloads the YAML.

## Phase 5: services and polish

- [x] **Shared services page:** list, create and edit services with forms
      from `GET /flow-services` schemas. Show which flows use a service.
      Secrets appear as names with a "set / not set" state.
- [x] Navigation: Flows in the header (exists), plus a launcher tile, and
      flows / runs / services in the console nav.
- [x] Keyboard shortcuts: Delete, Cmd+S, Cmd+Enter (run), F (fit view),
      Space+drag (pan).
- [x] Empty, loading and error states. A "daemon not running" state for runs
      (the daemon helper returns a Problem for it): link to the daemon
      controls in Tauri.
- [x] Dark mode check of the node and status colours.

---

## Backend requirements (to add to FLOWPLAN.md)

The UI needs a few things the backend plan doesn't have yet:

1. **Processor metadata** in `GET /flow-processors`: `title`, `description`,
   `category` (e.g. io, command, ai, mcp, control, service), `icon` (a
   lucide name), `config_schema`, `output_schema`, and whether it uses its
   input. Same for `GET /flow-services`.
2. **`layout:`** as an allowed top-level key in `FlowDefinition`. The engine
   ignores it; it only holds node positions.
3. **The source text** in the flow routes: `GET /flows/{name}` returns
   `{definition, source, format, version}`, and `PUT` accepts `source` (YAML
   text) plus `If-Match: <version>`. This keeps comments, and makes
   conflicts detectable.
4. **Structured diagnostics** from validate:
   `[{severity, message, step_id?, path?}]`, where `path` points into the
   step config (e.g. `["config", "params", "msg"]`), so the UI can mark
   fields.
5. **Run summaries** in `GET /flows` (last run status and time), and
   `GET /flow-runs?status=waiting` across flows for the "waiting for you"
   list.
6. **Step outputs on demand:** `GET /flow-runs/{id}/steps/{step_id}` (output
   + resolved config). Events don't carry full outputs, and the snapshot
   can be large.
7. **CORS / auth** for the event stream, in the same setup as `/chats`.

---

## Order and dependencies

| UI phase | needs backend |
|----------|---------------|
| 1 rendering | configure routes (backend Phase 5, "Configure" part) + processor metadata. These can be done before the run routes. |
| 2 runs | event model + run store (2), daemon runner + run routes (5) |
| 3 interactions | interactions (3) + answer route (5) |
| 4 editing | validate with diagnostics, PUT with source/version |
| 5 services | services (1) + `/services` routes |

Suggested backend order to unblock the UI early: Phase 0, then the
configure routes and processor metadata, then Phases 1–3, then the run
routes.

---

## Decisions (2026-12-13)

| topic | decision |
|-------|----------|
| Libraries | `@xyflow/react`, `@dagrejs/dagre` and `yaml` are added. |
| Node positions | Stored in the flow file under `layout:` (auto-layout for steps without a position). |
| Draft runs | None. "Save, then run" is enough. |
| Prototype | Deleted. |
| Placement | Both: a top-level area (header + launcher) and flows / runs / services in the console. |

## Progress (2026-12-13)

All phases are implemented. The backend requirements are in `geenii`
(FLOWPLAN phases 0–6), plus two additions for this UI: interactions of tool
approvals carry `tool: {name, arguments}`, and `GET /flow-services` gives
each shared service `used_by` (flow names) and `secrets` (name → set).

Files (`src/app/flows/`):

| area | files |
|------|-------|
| API | `api/flow-types.ts`, `api/flow-api.ts`, `api/use-flow-queries.ts`; `src/lib/ndjson.ts` |
| model | `model/flow-graph.ts`, `flow-layout.ts`, `flow-document.ts` (YAML document edits), `references.ts` (autocomplete), `templates.ts` |
| graph | `graph/flow-graph-view.tsx`, `step-node.tsx`, `icons.tsx` |
| runs | `runs/run-reducer.ts`, `use-flow-run.ts`, `run-page.tsx`, `run-timeline.tsx`, `run-event-log.tsx`, `step-run-panel.tsx`, `run-start-dialog.tsx`, `runs-list.tsx`, `runs-page.tsx` |
| interactions | `interactions/interaction-card.tsx`, `pending-interactions.tsx`; shared tool approval view in `components/interaction/tool-approval-view.tsx` |
| editor | `editor/flow-editor-page.tsx`, `use-flow-editor.ts`, `processor-palette.tsx`, `step-inspector.tsx`, `config-form.tsx`, `expression-input.tsx`, `flow-settings.tsx`, `yaml-source.tsx`, `diagnostics.tsx`, `new-flow-form.tsx` |
| pages | `flows-page.tsx`, `flow-view-page.tsx`, `flow-shell.tsx`, `services/services-page.tsx`; `app/launcher/launcher-flows.tsx` |

The flow pages are loaded lazily (`src/lib/lazy-element.tsx`), so React Flow,
dagre and yaml are not in the main bundle.

Routes: `/flows`, `/flows/new`, `/flows/:name`, `/flows/:name/edit`,
`/flows/:name/runs`, `/flows/:name/runs/:runId`, `/flow-runs`,
`/flow-services`, `/launcher/flows`; console sections
`/console/configure/flows`, `flow-runs` and `flow-services`.

Deviations from the plan:

- **Config form:** a custom schema-driven form instead of rjsf, since rjsf
  widgets have no room for a per-field value/expression toggle. Objects,
  lists and untyped values are edited as YAML; keys outside the schema are
  shown with a warning. rjsf is still used for run inputs, interaction
  forms and the services page.
- **Diagnostics paths** are dotted strings (`steps.2.config.url`), and
  `PUT /flows/{name}` takes `{text, format}` rather than `source`.
- **TOML flows** are edited as text only; the graph shows the saved
  definition (editing TOML structurally would lose its formatting).
- **Launcher:** a "Flows" tab (tiles, run buttons, "waiting for you")
  instead of a single tile.
- **Message inbox:** questions of waiting runs are added as entries that
  open the run (when `VITE_FEATURE_MESSAGE_INBOX_ENABLED` is set).
- **Flow settings** also edit `triggers` (as YAML) and `version`.
- **Secret state** on the services page is "set in the daemon's
  environment", the default secret provider.
- **Tests:** vitest (`vitest.config.ts`, `pnpm test`): `run-reducer.test.ts`
  (with a recorded event log) and `flow-model.test.ts`, 24 tests. The test
  files are left out of the app's `tsc` (`tsconfig.json` exclude).

Not done:

- Drag & drop and keyboard shortcuts are checked by hand only; there are no
  component tests.

## Questions

None at the moment.
