# geenii-ui — Developer Summary

Snapshot from 2026-11-12 (`dev` at `9800ac9`). This is the frontend for the geenii agent framework. The same code runs as a **web app** (Vite) and as a **desktop app** (Tauri 2). For the backend API it talks to, see [`docs/developer-guide/server.md`](../docs/developer-guide/server.md); the shorter developer guide is [`docs/developer-guide/web-ui.md`](../docs/developer-guide/web-ui.md).

**Stack:** React 19, TypeScript 5.9, Vite 7, Tailwind 4 with shadcn/ui (`cn` package for class merging), SCSS in some places, axios (only inside the `api` client), react-toastify, rjsf (JSON-schema forms), react-markdown with remark-gfm, wavesurfer.js and lucide icons (`lucide-react` 1.x since `acf8269`). There is no router library, no state library and no tests.

```bash
pnpm dev          # vite on :1430 (strictPort, required by Tauri)
pnpm build        # tsc && vite build -> dist/
pnpm tauri dev    # desktop shell; starts `pnpm dev` itself
```

## Boot sequence

```
main.tsx → App.tsx
  ThemeProvider              (light/dark/system, localStorage "geenii-theme")
  └ ServerContextProvider    serverUrl = VITE_XAI_API_URL || http://localhost:33311
     └ ApiProvider           api client (xai-web) + fetch/fetchJson bound to serverUrl
        └ AppContextProvider polls GET /api/v1/info every 60 s; provides isTauri, apiInfo
           └ (TauriWrapper if window.__TAURI__)
              └ AppRouter    hash router → page component
  ToastContainer
```

- **`ApiProvider` and `AppContextProvider` gate the whole app.** `ApiProvider` shows "Loading API..." until the client is created; `AppContextProvider` shows the full-screen "313 – Waiting for geenii" boot log (last 20 lines, duplicates collapsed) until `api.getInfo()` succeeds. If the backend is down, nothing else renders.
- `ApiProvider` always uses the web client (`initWebXapi`). The Tauri client (`api/xai-tauri.ts`, every method throws `NOT IMPLEMENTED`) is no longer selected; the code for it is commented out.
- **The server-config screen in `ServerContextProvider` never appears**, because `connected` is hard-coded to `true`.

## Routing (`app-router.tsx`)

A custom hash router: it listens to `hashchange`, matches paths with a regex, and supports `:param`. Pages read params through `useRoute()`. Links are plain `<a href="#/...">`. Unmatched paths render `NotFoundError`.

| Route | Page | Backend it needs | Works with current server? |
|---|---|---|---|
| `/` | `launcher/launcher-page` (agent launcher, `MainLayout`) | `agents/` | yes |
| `/agents` | `agents/agents-page` (AgentsView, `XchatProvider`) | `agents/`, `projects/`, `chats/*` (sidebar) | yes |
| `/agents/:name[/:contextId]` | `agents/agent-page` (AgentView + AgentChat, `XchatProvider` with the agent as default backend); `contextId` reopens an existing chat | `agents/{name}`, `agents/{name}/commands`, `tools/`, `chats/*` | yes |
| `/chat` | `chat/completion-chat-page` | `ai/chat/completion` | yes |
| `/completions` | `completion/completions-page` (quick text/image/audio buttons) | `ai/chat/completion`, `ai/image/generate`, `ai/audio/speech` | yes |
| `/audio` | `aiassist/audio-page` | `ai/audio/transcribe` | yes |
| `/flows` | `flows/flows-page` | none: `flowData` is never set, so the page always shows "Not implemented yet" | — |
| `/console` | `console/console-page` (`ConsoleLayout`) | — | yes |
| `/console/playground/{completions,tools,xchat}` | completion chat, `tools/tools.page`, `xchat/xchat-demo-page-1` | `ai/*`, `tools/*`, `chats/*` | yes |
| `/console/configure/:section` | `console/configure-page` — `agents`, `skills`, `mcp-servers`, `models` | `agents/*`, `skills/*`, `mcp/servers*`, `ai/models` | yes |
| `/console/catalog/:section` | `catalog/catalog-page` — `mcp` (Docker MCP catalog, OCI format), `models` (Ollama models) | static `public/assets/docker-mcp-catalog-oci.json`, `ollama-model-catalog-20261111.json` | yes |
| `/console/system/:section` | `console/system-page` — `info` (incl. daemon status), `stats`, `process-stats`, `scheduler`, `services`, `processes`, `settings` | `info`, `daemon/status`, `stats/usage`, `stats/processes*`, `scheduler/*`, `supervisor/*`, `pm/*` | partly (settings are not saved) |

`DashboardPage` (`dashboard/dashboard.page`) is no longer routed. The `/apps`, `/apps/:appId` and `/wschat` routes are commented out.

## Directory map (`src/`)

| Path | Role |
|---|---|
| `constants.ts` | `XAI_API_URL`, about 20 `VITE_FEATURE_*` flags (nav and settings visibility), prompt suggestions |
| `context/` | `server-context` (serverUrl), `api-context` (`useApi()`), `app-context` (`isTauri`, `apiInfo`) |
| `api/` | `xai.types.ts` (`IAiClient` and request/response types), `xai-web.ts` (axios client), `xai-tauri.ts` (stub), `ollama-api.ts`, `openai.types.ts` (unused) |
| `lib/utils.ts` | `joinUrl(base, path)` |
| `app/<feature>/` | One folder per feature: a `*-page.tsx` (wrapped in `MainLayout` or `XchatProvider`, plus `MainContent`; console pages use `ConsoleLayout`), views, a `components/` subfolder and local types (`agent-types.ts`, `tool-types.ts`) |
| `components/ui/` | shadcn primitives (managed by `components.json` and `shadcn_add.sh`) |
| `components/xchat/` | Agent chat component library (see below), exported from `index.ts` |
| `components/layout/` | `MainLayout` + `MainSidebar` (main shell: icon rail plus a panel with the xchat session list), `console-navdata.tsx` (console menu), `ConsoleLayout` + `ConsoleSidebar`, `MainContent`, `MessageInbox` (mock data only), `XchatLayout` + `XchatSidebar`. `Layout` + `Headerbar` (old black top nav) are no longer used |
| `components/tauri/` | `TauriWrapper` (custom title bar and panel), updater/settings panel items, `useTauri` (`invoke('execute_command')`), `tauri-docker-api` |
| `components/` (rest) | Shared parts: `Popup`, `json-view`, `output-data-markdown`, `TypewriterText`, `filterable-select`, uploader, file-list (`backend-switcher` moved to `components/xchat/`) |
| `hooks/` | `useModels` (`GET /api/v1/ai/models`, one shared request per server), `useNotification` (toast wrapper), `use-mobile` (used by the shadcn sidebar) |
| `features/errors/` | Error pages; only `NotFoundError` is used |
| `public/pm/index.html` | Standalone process-manager page (moved from the backend's `www/pm.html`), served by Vite/nginx at `/pm/` |
| `app-socket.tsx`, `convo.ts` | JSON-RPC WebSocket chat prototype (`ws://localhost:33311/ws`); not mounted, and the server has no `/ws` |

## How things talk to the backend

**Use `useApi()`** (`context/api-context.tsx`). All feature code now goes through it:

| Member | Use |
|---|---|
| `fetchJson(path, init?)` | Returns parsed JSON; throws `ApiError` (`api/api-error.ts`) on non-2xx, with `message` = Problem `detail`, plus `status`, `problem` and axios-style `response` |
| `fetch(path, init?)` | Plain `fetch` with relative paths resolved against `serverUrl`; use it when you need the status or the error `detail` |
| `api` | `IAiClient` for `getInfo` and the `/ai/*` calls |
| `apiBaseUrl` | The server URL (passed to `createAgentBackend`) |

Paths are written as `/api/v1/...`. Absolute URLs pass through unchanged. Static assets in `public/` (`/assets/*.json`) are loaded with the global `fetch`, not the API one.

Exceptions: `mcp-server-provider` still reads `ServerContext` in addition to `useApi()`, and the xchat `agent-backend.ts` builds URLs itself with `joinUrl(baseUrl, …)` because it lives outside React context.

**Errors:** the server returns real HTTP status codes with a `Problem` body `{error, status, detail}` (also for unhandled exceptions, with CORS headers), so the browser can read error bodies.

## Feature notes

- **Main layout** (`components/layout/main-layout.tsx`, `main-sidebar.tsx`): a collapsible shadcn sidebar (closed by default) with an icon rail (logo link to `#/`, New Chat → `#/agents/default`, Agents, Console, `NavUser`) and a 350px panel holding an optional `sidebarHeader` and the xchat session list. The list shows only the sessions of the selected backend's agent, as links to `#/agents/<agent>/<contextId>`. `XchatProvider` (`app/xchat/xchat-provider.tsx`) wraps it in a `ChatProvider` with a `BackendSwitcher` (echo or any agent; default `default`, or the `defaultBackend` prop) in the header; the agents pages use it.
- **Agent launcher** (`app/launcher/launcher.view.tsx`, route `#/`): an app-launcher grid of agents, grouped in sections by scope (Global, User, Project, Other). Search filters by name, label, description and model (Enter opens the first match). Starred agents sit in a dock pinned to the bottom edge of the screen, with a "Configure agents" link; stars are kept in `localStorage` (`geenii.launcher.starred`, `default` starred when nothing is stored). Tiles are gradient squircles with initials, hue derived from the name. Hover (about 450 ms) or the ⓘ button opens a details popover (scope, description, model, tools, skills, MCP servers, working dir, star toggle, Launch, configure link); the button pins it open.
- **Agents grid** (`app/agents/agents.view.tsx`): `GET /api/v1/agents/` (a bare array of `AgentType`). A card grid with scope and class badges, model, MCP servers, tools (MCP prefixes shortened, max 5 shown), skills and the working directory ("No directory access" without one), plus loading, error, empty and refresh states. Scope tabs (All/Global/User/Project, with counts) and a project select (from `GET /api/v1/projects/`, failure is not fatal) filter the grid. Used on `#/agents` (and the unrouted dashboard); each card links to `#/agents/<name>`.
- **Agent page** (`app/agents/agent.view.tsx`, `agent-chat.tsx`): an xchat bound to the agent fills the viewport; its card header shows the short info (name, model, one-line description, tool/MCP/skill counts). **Details** opens a dialog with the full sections: `model_parameters`, tools (built-in ones with descriptions from `/tools/`, MCP tools grouped by server), skills with descriptions (from `/agents/{name}/commands`), system prompt and markdown instructions. The chat (`createAgentBackend({ agent })`, no session list) gets the route's `contextId`, so sidebar links reopen a past chat; "New chat" remounts the `ChatProvider`, the old session stays on the server.
- **Tools** (`app/tools/tools.view.tsx`): tools as badges grouped by `type`, with a filter box. Clicking a badge opens an inline details pane: parameters table, an rjsf form built from `parameters`, Execute, and a result shown as text or JSON with timing. Errors show the Problem `detail`. Used on the dashboard, `#/tools` and settings.
- **xchat** (`components/xchat/`, page `app/xchat/`): the current agent chat.
  - `ChatProvider` + `useChat(selector)` hold session state; `Chat` renders messages, input, status and errors.
  - Content parts are rendered by `parts/` (`tool-parts`, `media-parts`, `widget-parts`, with an `UnknownPart` fallback); slash command menu (`chat-command-menu`), voice input, session list.
  - **Widgets** (`widget` content parts: dot-notation `name`, free-form `data`, optional `heading` rendered by `WidgetPart` as a small header above the widget or fallback, fallback `text`): `WidgetPart` looks the name up in the provider's `widgets` (`<ChatProvider widgets={…}>`, `useChatWidgets()`), then in `defaultWidgets`; unknown widgets show `text` as markdown. Each widget is wrapped in `WidgetErrorBoundary`: a widget that throws while rendering shows its fallback and a note instead of taking down the page. Built-ins live in `parts/widgets/`, one file each, registered in `widgets/index.ts`: `geenii.clock`, `table`, `list`, `barchart`, `linechart` (SVG, `--chart-*` colors), `donut` (CSS conic-gradient), `gauge` (SVG half circle, thresholds), `heatmap` (weekly activity grid, UTC day math), `scatter` (SVG, bubbles via `size`), `funnel`, `treemap` (exported `squarify` layout, one level of `children`), `sparklines` (trend table, `good: 'down'` flips the change colour), `stat`, `status` (status page with uptime history bars), `progress`, `steps`, `keyvalue`, `json` (collapsible tree), `csv` (`parseCsv` + table), `code`, `diff` (unified diff text), `filetree`, `timeline`, `countdown`, `html` (`srcDoc`, sandboxed with scripts), `iframe` (http(s) url; click-to-load unless `trusted`; scripts only with `scripts`; "Open" button), `postbutton` (POSTs JSON to a url, success only on the expected status, default 200; optional confirm step), `links` (search results), layout widgets `tabs` (only the active tab is mounted), `grid` (CSS auto-fill grid capped at `columns`, `wide` items span a row) and `accordion` (closed sections unmounted, `multiple: false` for one at a time), which render children with `ChildContent` (`child-content.tsx`: nested widget through `WidgetPart`, else markdown; imports `widget-parts` circularly, fine since it is only used while rendering), `weather` (emoji from the condition text), and the reply widgets `choices`, `form` and `rating` (send a plain user message via `useChatReply`, disabled while a turn runs, locked once a later user message exists). Easter eggs: `matrix` (canvas digital rain), `terminal` (self-typing retro terminal), `snake` (playable, keyboard when focused), `fortune` (cowsay), `dice`. Dev aid: `geenii.dev.errorboundarytest` throws while rendering (optionally after `delay` ms) to exercise `WidgetErrorBoundary`. Shared helpers: `use-now.ts`, `copy-button.tsx`, `use-reduced-motion.ts` (animated widgets show their end state), `safe-url.ts` (http(s)-only url check). No new dependencies. Docs (data shapes, security, adding widgets): `docs/developer-guide/widgets.md`.
  - System messages with a `widget` part render as full-width cards styled by `level`; other system messages stay small centered notices (`chat-message.tsx`).
  - Pluggable `ChatBackend`: `createAgentBackend` (the `/chats` NDJSON stream, approvals via `/interactions`, cancel, commands from `/agents/{name}/commands`) or `createEchoBackend` (offline; send "example", "widgets" or "tool…"; hidden: "matrix", "boot", "snake", "fortune", "dice", "crash"). The widget demos are system messages from `sampleWidgetMessages()` in `backends/echo-examples.ts`, in groups (Data, Charts and numbers, …) each led by a small system text message; the two `geenii.iframe` demos need network access.
- **Process manager** (`app/console/components/process-*.tsx`, `#/console/system/processes[?pid=…]`): lists `pm` processes (optionally finished ones) with polling, details for the selected one, kill/force kill, delete, garbage collection with a dry-run preview, and a start dialog (command, cwd, `KEY=VALUE` env). `process-output.tsx` pages the captured output in chunks via `offset`/`limit` and follows a running process.
- **Scheduler** (`scheduler-config-view.tsx`, `scheduler-task-dialog.tsx`, `#/console/system/scheduler`): the scheduler config with each task's live state (next/last run, running) when the daemon runs; add, edit, delete and run-now. The dialog converts between a command line and argv (POSIX-style quoting) and shows whether a running daemon reloaded the file.
- **Process stats** (`process-stats-view.tsx`, `#/console/system/process-stats`): run stats from the process event log (finished runs by state, restarts, timeouts, per task/service), a filterable event log of runs and control actions, and a CSV export. Reuses the chart parts exported by `usage-stats-view.tsx`.
- **Services** (`supervisor-config-view.tsx`, `supervisor-service-dialog.tsx`, `#/console/system/services`): the supervisor's services config with each service's live state (running/restarting/stopped, pid, uptime, last exit), polled while the daemon runs; add, edit, delete, start, stop, restart and a live log per service. Services started ad hoc in the daemon are listed too (control only).
- **System info** (`system-info-view.tsx`): the `/info` data as copyable key/value rows plus the daemon status (process manager, scheduler, supervisor).
- **Catalogs:** `ollama-models.tsx` lists the Ollama library snapshot with search, sorting (e.g. most pulled), capability/size badges, tags and a copyable `ollama pull` command (it shows no installed state and does not pull). `docker-mcp-catalog-oci.tsx` renders the Docker MCP catalog in the OCI format (title, icon, description, pulls, secrets/config). The v3 components are kept for the old format (`-v3` suffix).
- **Completion chat** (`app/chat`): `ChatContextProvider` holds messages, model, tools, files and `chatId`. `CompletionChat` sends one prompt per turn to `ai/chat/completion` and keeps `context_id` as `chatId`. `ChatModelSelector` offers the server's models (`useModels()`) and picks the first one until the user chooses.
- **Two chat stacks remain:** `app/chat` (completion chat) and xchat (agent chat), with separate message types. The old assistants and geechat stacks have been removed. `app-socket.tsx` is a dead third one.
- **Settings:** a sidebar of tabs, gated by flags. Profile, appearance and default-model forms are rjsf schemas from `settings-forms.ts`. **Submit only does `console.warn`**, so nothing is saved. Other tabs reuse views (Tools, MCP, Apps, Ollama models, system info, audio).
- **Apps:** `tauri-app-viewer` calls the Rust commands `register_app` and `get_site_iframe_url` to serve `~/.geenii/apps/<name>/` through the `geenii://` protocol. Both app routes are disabled and the server has no `apps/` endpoint.
- **Flows:** a hand-written SVG graph editor (`flowgraph-*`). Its `{nodes, edges}` model does not match the backend's YAML flow spec, and the page never loads data.

## Tauri shell (`src-tauri/`)

- `lib.rs` sets up plugins (shell, opener, process, updater, autostart), a tray menu with a "Create task" window, the `geenii://` microsite protocol, and these commands: `register_site_root`, `register_app`, `open_site_window`, `get_site_iframe_url`, `create_task`.
- `server.rs` starts and stops the **`geeniid` sidecar** (skipped in dev mode). `tauri.conf.json` now has an empty `externalBin` and nothing builds `geeniid`, so a release build's setup calls `.sidecar("geeniid")` with no binary; since `start_server` errors are propagated with `?`, app startup likely fails. Remove the call or bundle the Python backend.
- The `execute_command` command is commented out in Rust, so `useTauri.executeCommand` and `tauri-docker-api` (Docker/MCP catalog) fail at runtime. `docker.rs` is not compiled (`//mod docker`).
- **CSP blocks external iframes:** `frame-src` in `tauri.conf.json` only allows `'self' geenii: http://geenii.localhost http://localhost:33311`, so the xchat `geenii.iframe` widget cannot load external pages in the desktop app (the browser build is fine; its "Open" button still works). Fixing it means adding `https:` or specific hosts to `frame-src`, which widens what the app may embed.

## Known bugs and cleanup list

- **Unused files** (never imported): `api/openai.types.ts`, `api/xai-tauri.ts` (only reachable via the unused `initTauriXapi`), `app-socket.tsx` + `convo.ts`, `app/apps/{app-page,apps-page}.tsx` (routes disabled), `app/dashboard/dashboard.page.tsx`, `app/chat/components/ChatPopup.tsx`, `app/completion/components/QuickOllamaTextGenerationPopupButton.tsx` (the only user of `ollama-api.ts`), `app/mcp-servers/types.ts`, the `public/assets/{docker-mcp-catalog-v3,ollama-model-catalog}.json` files if the v3/old catalog components go, `components/{json-debug-view,search-form,split-layout-h,split-layout-v}.tsx`, `components/form/schema-form-dialog.tsx`, `components/voice-recorder/VoiceRecorder.tsx`, `components/file-list/{index.ts,FileListDemo.tsx}`, `components/uploader/FileUploaderExample.tsx`, `features/errors/*` (all except not-found).
- **Small bugs:**
  - `CompletionResponse` / transcription types in `xai.types.ts` lack `output_text`, which the server returns and the UI reads (`completion-chat`, `ChatInput`, `AiAssistVoicePrompt`, xchat voice input).
  - `MainSidebar` still carries shadcn sample content: "Acme Inc / Enterprise" branding, the `shadcn.jpg` avatar (user now `geenii`) and an "Unreads" switch and search box that do nothing.
  - The sidebar's active item is local state, and each page mounts its own `MainLayout`, so after navigating it always highlights the first item (**New Chat**).
  - `XchatSessionsSidebarGroup` calls its hooks inside `try`/`catch` and `useMemo` after early returns, which breaks the rules of hooks (it works only while the provider presence never changes for a mounted instance).
  - On pages without a `ChatProvider` (the launcher), the sidebar panel shows "Failed to load sidebar group" instead of a session list.
  - Session links (`#/agents/${session.agent}/${session.id}`) do not URL-encode the agent name or id. (Opening a session now works through the route's `contextId`.)
  - `xai-web.ts` has a `generateVideo` call to `/ai/video/generate`, and `console/components/apps-settings.tsx` fetches `/api/v1/apps/`; the server has neither.
  - `AudioRecorder` has commented-out `@mui` imports.
  - `geenii.iframe` cannot load external pages in the Tauri app (CSP `frame-src`, see Tauri shell above).
- **Hard-coded values:** the quick-generation buttons on `#/completions` use fixed models (`ollama:mistral:latest`, `openai:dall-e-2`, `hf:kokoro`), and the WebSocket URL.
- **Mixed styling:** Tailwind and shadcn alongside `.scss` files (`App`, `Animate`, `Chat`, `AiAssist`, `flowgraph`). The unused `Layout` nav uses fixed black and gray colors that ignore the theme.
- **Versions:** UI and Tauri are at 0.3.1, the Python backend at 0.3.4. `README.md` is minimal (and has a questionable `pnpm run build --app`).

## Suggested tidy-up order

1. Delete the unused files listed above and the dead WebSocket prototype.
2. Add the missing response fields (`output_text`) to `xai.types.ts`.
3. Merge the completion chat into xchat (one chat stack, one message type).
4. Decide on apps, settings persistence and flows: add backend endpoints or remove the pages (MCP server endpoints exist now).
5. Fix the Tauri sidecar (release builds) and the `execute_command` call, or remove them.
6. Replace the sample content in `MainSidebar` and fix its hook usage.
