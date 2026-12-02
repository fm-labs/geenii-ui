# Projects

A project is a folder with data, some metadata, and geenii specific actions (invoking agents on the
folder, etc.). Projects are configured in the user settings (`projects` in `settings.json`).
This plan covers the project workspace: the view in which a user works on one project.

## Backend API

Served by the geenii server, see `/openapi.json` (tag `projects`). Read from v0.4.2.

| Endpoint                                        | Returns                                              | Used by          |
|-------------------------------------------------|------------------------------------------------------|------------------|
| `GET /api/v1/projects/`                         | `ProjectInfo[]`: id, name, path, trusted, readonly, exists | launcher, console |
| `POST /api/v1/projects/`                        | `ProjectInfo`, body: path, trusted, readonly; 403 outside of `allowed_project_roots` | console          |
| `DELETE /api/v1/projects/{project_id}`          | 204; the directory is not touched                    | console          |
| `GET, PATCH /api/v1/projects/{project_id}/settings` | `ProjectSettings`: trusted, readonly             | console, workspace (PATCH) |
| `GET /api/v1/projects/{project_id}`             | `ProjectDetails`: + agents, skills, mcp_servers, integrations, git | workspace        |
| `GET /api/v1/projects/{project_id}/dir?path=`   | `ProjectDir`: entries of one directory               | file tree        |
| `GET /api/v1/projects/{project_id}/file?path=`  | `ProjectFile`: utf-8 or base64 content (max. 10 MB)  | file view        |
| `PUT /api/v1/projects/{project_id}/file?path=`  | `ProjectFileInfo`, 201 if created                    | editor, new file |

What this means for the UI:

- `dir` is not recursive, so the tree loads each directory when it is first expanded.
- Entries include hidden files and are sorted by the server (directories first, then by name).
- All paths are relative to the project directory; `""` is the project directory itself.
- `type: "other"` entries (sockets, symlinks leading out of the project) can't be opened.
- Entries below a symlinked directory are returned with the path of the symlink's *target*. The tree builds
  its own paths (parent path + name), so that a linked directory and its target stay separate nodes.
- Files of untrusted projects are not accessible (403), and missing directories are a 404. The details are
  available in both cases, so the workspace checks them first and explains instead of requesting files.
- `agents`, `skills`, `mcp_servers` and `integrations` of the details are null if the project is not accessible. Invalid definitions are
  included, with an `error`. The values of `env` and `headers` of MCP servers are masked, so only the names are shown.
- There are no endpoints yet to create, rename, move or delete entries (besides writing a file), or to watch for changes.
- Project settings (`trusted`, `readonly`) are saved in the user settings by the server. A change of `trusted` reloads
  its agents. Files of `readonly` projects can't be written through the API (403); agent tools don't check it.
- Untrusted projects are to be read-only by default. The server's default is `false` for all projects, so the UI always
  sends `readonly` when it adds one.

### Proposed: free metadata (`meta`)

Not implemented by the server yet. A key-value object per project, for data that the server stores but doesn't act on
(e.g. label, color, pinned, notes). What the server acts on stays a typed setting (`trusted`, `readonly`, ...).

Stored next to the settings of the project, so it is removed with the project:

```json
"projects": { "/path/to/project": { "trusted": true, "readonly": false, "meta": { "ui.pinned": true } } }
```

| Endpoint                                   | Body                      | Returns             |
|--------------------------------------------|---------------------------|---------------------|
| `GET /api/v1/projects/{project_id}/meta`   |                           | the whole object    |
| `PATCH /api/v1/projects/{project_id}/meta` | the keys to change        | the whole object    |

- `meta` is also part of `ProjectInfo` (and so of `ProjectDetails`), as the project list may show it. `{}` by default, and
  if the stored value isn't an object.
- PATCH replaces the values of the given keys (nested values are not merged), and removes the keys that are `null`. The
  other keys stay. The merge has to be done inside of `update_user_settings()`: `update_project_settings()` would replace
  the whole object, and lose concurrent changes.
- Keys: `[A-Za-z0-9_.-]{1,64}`, with the owner as prefix (`ui.`, `<plugin>.`). Values: any JSON.
- Limits: 64 keys, 16 KB as JSON for the whole object (413).
- Also for untrusted, readonly and missing projects: it isn't part of the project directory. No reload of the agents.
- Never part of agent prompts, and not for secrets: it is neither masked nor encrypted. Only its keys are logged.

## UI

Route: `#/project/:projectId` (`#/project` stays the launcher tab).

```
+---------------------------------------------------------------+
| < [toggle]  project name   /path/to/project         [trust]   |  header
+------------------+--------------------------------------------+
| FILES   [actions]|  project > dir > file                      |
|  > .geenii       |--------------------------------------------|
|  v src           ||                                           |
|      main.py     ||  content area                             |
|    HELLO.md      ||  (tabs: overview, open files)             |
+------------------+--------------------------------------------+
                   ^ draggable separator
```

Files, in `src/app/projects/`:

| File                    | Content                                                                   |
|-------------------------|---------------------------------------------------------------------------|
| `projects-api.ts`       | API types, URL helpers, `useProject`, `useProjectFile`                    |
| `use-project-tree.ts`   | Tree state: loaded directories, expanded paths, lazy loading, refresh      |
| `project-file-tree.tsx` | The tree itself: rows, icons, keyboard navigation, toolbar                |
| `project-layout.tsx`    | Header slot and the panes: files (resizable, collapsible) and chat (resizable, toggled in the header), kept in localStorage |
| `project-chat.tsx`      | Chat pane: xchat with the agents of the project, previous chats            |
| `project-content.tsx`   | Content area: tabs with the project overview and the open files           |
| `project-git.tsx`       | Git section of the overview, git badge of the header                      |
| `project-settings.tsx`  | Editor of the project settings                                            |
| `project-integrations.tsx` | Integrations: other tools and programming environments with files or folders in the project directory |
| `project-definitions.tsx` | Agents, skills and MCP servers in the overview                          |
| `file-tabs.tsx`         | Tab bar                                                                   |
| `file-view.tsx`         | An open file: path, actions, viewer by file type, errors                  |
| `text-view.tsx`, `code-view.css` | Text with line numbers and syntax highlighting                   |
| `markdown-view.tsx`     | Rendered markdown                                                         |
| `text-editor.tsx`, `use-file-draft.ts` | Text editor; unsaved changes of a file                     |
| `new-file-dialog.tsx`, `discard-dialog.tsx` | Popups: new or duplicate file, unsaved changes                     |
| `project-actions.ts`    | Actions of the project, its folders and its files                         |
| `project-menu.tsx`, `project-remove-dialog.tsx` | "…" menu of the header; confirmation      |
| `image-view.tsx`        | Images                                                                    |
| `file-types.ts`         | File kinds, languages, link resolution                                    |
| `project-page.tsx`      | Route element: loads the project and puts the parts together              |

## Plan

### Phase 1: layout and file tree

- [x] Route and page for a project
- [x] Launcher: project tiles open the workspace (their agents stay available via the agent count),
      Enter in the search opens the first match
- [x] 2-pane layout with header; resizable and collapsible file pane
- [x] File tree: expand/collapse, selection, file type icons, indent guides, keyboard navigation (ARIA tree)
- [x] File tree wired to the API: lazy loading, refresh, loading/empty/error states, retry
- [x] Toolbar: show/hide hidden files, collapse all, refresh
- [x] Untrusted and missing projects
- [x] Content area: overview with the project's metadata, placeholder with the metadata of the selected file

### Phase 2: view files

- [x] Load the selected file; text with syntax highlighting, rendered markdown, images
- [x] Markdown: source toggle, frontmatter, links and images relative to the file
- [x] Fallbacks for binary, empty and too large (413) files; no highlighting above 200,000 characters, and only the
      first 1,000,000 are shown until more is requested
- [x] Selected file in the URL (`#/project/:projectId?file=...`), so that it survives a reload; its parent
      directories are expanded in the tree
- [x] Open files as tabs
- [x] Copy and reload a file; the refresh of the tree reloads the open files, too
- [x] Desktop app: `img-src` with `blob:` in the CSP (`tauri.conf.json`), which images need

### Phase 3: edit files

- [x] Text editor with explicit save (`PUT file`), unsaved changes guard; not for read-only projects. No editor library:
      a text area on top of the highlighted text, up to 1 MB. Line endings of the file are kept.
- [x] New file (`PUT file` with `create_dirs`), refused if the file exists
- [ ] Detect changes on disk before saving (compare `modified`)
- [ ] Rename, move, delete, new folder, upload (needs new endpoints); to be added to the context menus

### Actions

Defined in `project-actions.ts`, as data for context menus and dropdowns (`components/action-menu.tsx`).

- [x] Project: new file, refresh, ask agent, copy path, reveal, settings, remove. In the header ("…"), and as the context
      menu of the empty area of the tree
- [x] Folder: expand/collapse, refresh, ask agent, new file, copy (relative) path, reveal
- [x] File: open, ask agent, new file, duplicate, copy (relative) path, download (web), reveal. Also in the tabs, with
      close, close others, close all
- [x] Ask agent: opens the chat pane with an agent of the project, and adds the path to its input (not sent)
- [x] Reveal in Finder / file manager: desktop app with a local server only
- [x] Shift+F10 opens the context menu of the focused entry

### Phase 4: geenii actions

- [x] Resizable chat pane on the right, toggled in the header: agent picker (the default agent first), previous chats, new chat
- [x] The tree, the open files and the project details are refreshed after each turn of an agent. Files with unsaved
      changes are not reloaded; saving them overwrites the changes of the agent (see phase 3, detect changes)
- [x] Invoke agents on a file or folder (context menu in the tree, see "Actions")
- [x] Agents, skills and MCP servers defined in `.geenii`, in the overview; invalid ones with their error, all as links
      to the file they are in. Reloaded by the refresh of the tree.
- [x] Git info: branch, upstream, changes, last commit and remotes in the overview; branch in the header

### Metadata

- [x] Integrations (`.claude`, `.codex`, `.vscode`, `.idea`, `package.json`, ...) in the overview; detected by the server, see
      `project_integrations.py` in geenii
- [ ] Server: `meta` endpoints (see "Proposed: free metadata")
- [ ] API types, read and change the metadata of a project
- [ ] Editor of the keys and values in the overview; other views use the keys they know

### Console: manage projects

- [x] List of the projects (`#/console/configure/projects`)
- [x] "Add project" popup
- [x] Edit the settings of a project: popup in the list, and in the overview of the workspace
- [x] Remove projects, with a confirmation

### Later

- [ ] Virtualized tree for very large directories (e.g. an expanded `node_modules`)
- [ ] Remember the expanded directories and open tabs per project
- [ ] Audio, video and PDF files; download
- [ ] Refresh on file changes (needs a watch endpoint or socket events)
- [ ] Quick open / search in files (needs a search endpoint)
