# [TASK-072] Published `@katlux/dev-mcp` Package (Schema-Enforced AI Task & Workflow Engine) & Installation Docs Update

- **Status**: `PAUSED (Feature Freeze)`
- **Priority**: `P2 (Medium / New Package & Ecosystem DX)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp-workflow` (new npm package in `packages/katlux-mcp-workflow`, depending on `@katlux/mcp-core`), `@katlux/mcp-core` (`packages/katlux-mcp-core`), `@katlux/mcp-helper` (`packages/katlux-mcp-helper`), `@katlux/showcase` (`apps/showcase/pages/home/install.vue`, `apps/showcase/pages/mcp/`, `apps/showcase/pages/developers/index.vue`), `.agents/rules/rules.md`
- **Depends On**: `[TASK-075]` (Three-Package Katlux MCP Plugin Architecture: `Core`, `Helper`, `Workflow`)
- **Related Tasks**: `[TASK-075]`, `[TASK-071]`, `[TASK-073]`, `[DEBT-038]`, `[DEBT-044]`
- **Assignee**: Unassigned

---

## 1. Objective

1. **Create and publish `@katlux/dev-mcp`** as a standalone, opt-in npm package for developers who want to adopt the **KatluxShowcase AI-first engineering methodology** (`todo/INDEX.md`, `todo/tasks/`, `todo/archive/`, strict dual-case test gates, and rule scaffolding).
2. **Enforce Deterministic Task Formatting via Parameter-Only MCP Read/Write**:
   - AI agents must **never** directly edit or write `todo/**` markdown files via `write_file` or `edit_file` (which causes format drift, inconsistent status strings like `Open` vs `[ ] TODO`, or `INDEX.md` desync).
   - Instead, the AI passes **structured tool parameters only** (title, priority, milestone, packages, objective/description, deliverables, acceptance criteria, verification commands, status transitions), and `@katlux/dev-mcp` deterministically reads, validates, and writes both the task file and `todo/INDEX.md` atomically.
3. **Surface Broken-Format Files & All Archived Specs**:
   - Detect and report any task/index file with a broken or legacy format (missing sections, non-standard status strings, table vs. bullet metadata drift, or `INDEX.md` desync), with an automated `repair` / normalize command.
   - Surface **all** archived files under `todo/archive/**` (even if only filename/header-indexed or in a legacy format) so no historical bug or task is ever hidden from search.
4. **Update Installation & Developer Documentation (`apps/showcase/pages/home/install.vue` & `/developers`)**:
   - Add `@katlux/mcp@alpha` to **"1. Install Full Ecosystem"** (`install.vue L50-L55`) and replace stale `@0.1.0-alpha.24` pins (`L158`, `L204`).
   - Keep `@katlux/dev-mcp` in its **own separate, opt-in section** on the Installation page (never bundled into the standard install command so developers are never tricked into installing workflow tooling they didn't ask for).

---

## 2. Deliverables & Architecture

### 2.1 Strict Boundary: `@katlux/mcp` (Standard) vs. `@katlux/dev-mcp` (Opt-In Workflow)
| Package | Audience | Installation Placement | Scope |
| :--- | :--- | :--- | :--- |
| **`@katlux/mcp`** | Every developer building an app with Katlux | Included in **"1. Install Full Ecosystem"** & standard AI Assistant setup | Component/provider/token queries (`katlux_query`), code scaffolding (`katlux_scaffold`), linter (`katlux_validate_code`), and tracker-agnostic project/diff/test introspection (`katlux_inspect_project`). |
| **`@katlux/dev-mcp`** | Developers who explicitly choose the KatluxShowcase AI workflow | **Separate dedicated section** on Installation & Developer Hub pages | Owns `todo/` folder structure (`INDEX.md`, `tasks/`, `archive/`), parameter-only task CRUD, format validation/repair, and workflow rule scaffolding. |

### 2.2 `@katlux/dev-mcp` Tool Suite (`packages/katlux-dev-mcp`)

#### 1. `katlux_dev_init` (Workflow & Folder Scaffolding)
- Creates the canonical `todo/` hierarchy (`todo/INDEX.md`, `todo/README.md`, `todo/tasks/`, `todo/archive/INDEX.md`) and `.agents/rules/` templates (including the rule forbidding direct `write_file`/`edit_file` on `todo/**`).
- Non-destructive: never overwrites existing files without explicit opt-in.

#### 2. `katlux_dev_task` (Parameter-Only Task CRUD & Lifecycle State Machine)
The AI never writes raw markdown for tasks; it calls `katlux_dev_task` with structured parameters:
- **`action: 'create'`**:
  - Inputs: `kind` (`'TASK' | 'BUG' | 'DEBT' | 'RFC'`), `title`, `priority` (`'P0' | 'P1' | 'P2' | 'P3'`), `milestone`, `packages` (`string[]`), `relatedTasks` (`string[]`), `status` (strictly enum-validated: `'[ ] TODO' | '[~] IN PROGRESS' | 'PAUSED (Feature Freeze)'`), `objective` (`string`), `deliverables` (`Array<{ heading: string; items: string[] }>`), `acceptanceCriteria` (`Array<{ text: string; kind?: 'positive' | 'negative' | 'general' }>`), `verification` (`string[]`).
  - Auto-computes the next ID across both `todo/tasks/` and `todo/archive/**`, writes the canonical markdown file in `todo/tasks/`, and inserts the row into the matching table in `todo/INDEX.md` atomically.
- **`action: 'update'`**:
  - Updates specific structured fields (e.g. `objective`, `deliverables`, adding/checking `acceptanceCriteria` items by index, updating `verification` commands) while preserving canonical markdown structure.
- **`action: 'transition'`**:
  - Transitions status strictly between allowed states (`[ ] TODO` ↔ `[~] IN PROGRESS` ↔ `PAUSED (Feature Freeze)` → `[x] CLOSED`).
  - **Gate**: Rejects transitioning to `[x] CLOSED` if any acceptance criterion checkbox is still unchecked `[ ]`, and updates both the task file header and `todo/INDEX.md` in a single atomic operation.
- **`action: 'archive'`**:
  - Moves `[x] CLOSED` tasks from `todo/tasks/` to `todo/archive/<milestone>/tasks/`, updates `todo/INDEX.md`, and updates `todo/archive/<milestone>/INDEX.md`.

#### 3. `katlux_dev_inspect` (Task Query, Archive Index & Broken-Format Doctor)
- **`scope: 'list' | 'get'`**:
  - Returns compact, structured task data filtered by `kind`, `status`, `priority`, `package`, or keyword without the AI reading `todo/INDEX.md` directly.
- **`scope: 'archive'`**:
  - Indexes **every** file under `todo/archive/**` by filename/ID and header metadata.
  - Even if an older archived file does not match the current template or cannot have its body parsed, it is still indexed by filename/ID/title with an `[unparsed / legacy format]` tag so agents can always discover and inspect it.
- **`scope: 'doctor'` (Broken Format & Drift Detector + Auto-Repair)**:
  - Scans `todo/INDEX.md`, `todo/tasks/*.md`, and `todo/archive/**/*.md` and flags:
    1. **Invalid status strings** (e.g. `Open`, `Closed`, `WIP` instead of the canonical enum).
    2. **Header structure drift** (e.g. `| Metadata | Details |` tables vs. canonical `- **Status**:` bullet metadata).
    3. **Missing required sections** (`## 1. Objective`, `## 2. Deliverables & Architecture`, `## 3. Acceptance Criteria`, `## 4. Verification`).
    4. **Index desync**: tasks present in `todo/tasks/` but missing from `todo/INDEX.md`, broken links in `todo/INDEX.md`, or status/priority mismatch between `INDEX.md` and the task file.
    5. **Stale codebase references**: file paths listed in a task spec that no longer exist in the workspace.
  - Supports `repair: true` to automatically normalize legacy/broken task headers and re-sync `todo/INDEX.md`.

### 2.3 Documentation & Installation Page Updates (`apps/showcase`)
1. **[`apps/showcase/pages/home/install.vue`](file:///home/cagatay/Desktop/projects/KatluxShowcase/apps/showcase/pages/home/install.vue)**:
   - **Section `1. Install Full Ecosystem` (`L50-L55`)**: Add `@katlux/mcp@alpha` to the `npm install` command. Do **not** include `@katlux/dev-mcp` here.
   - **Section `🤖 AI Assistant Integration & MCP Server` (`L129-L208`)**: Replace stale `@katlux/mcp@0.1.0-alpha.24` pins (`L158`, `L204`) with `@katlux/mcp@alpha`.
   - **New Separate Section `📋 AI Task & Workflow Management (@katlux/dev-mcp) (Optional)`**:
     - Clearly explain that `@katlux/dev-mcp` is a separate, optional MCP server for developers who want to use the KatluxShowcase structured `todo/` task, bug-tracking, and verification workflow.
     - Provide its own dedicated `npm install -D @katlux/dev-mcp@alpha` / `npx @katlux/dev-mcp` setup snippet.
2. **[`apps/showcase/pages/developers/index.vue`](file:///home/cagatay/Desktop/projects/KatluxShowcase/apps/showcase/pages/developers/index.vue)**:
   - Add cards for `@katlux/mcp` and `@katlux/dev-mcp` explaining their distinct roles.

---

## 3. Acceptance Criteria

- [ ] **Positive (Parameter-Only Creation & Atomic Sync)**: Calling `katlux_dev_task({ action: 'create', ... })` generates a canonically formatted markdown file in `todo/tasks/` and adds the matching entry to `todo/INDEX.md`.
- [ ] **Negative (Status & Close Gate Enforcement)**: `katlux_dev_task` rejects non-canonical status strings (e.g. `"Open"`, `"Done"`) and refuses to mark a task `[x] CLOSED` while any acceptance criterion remains unchecked `[ ]`.
- [ ] **Positive & Negative (Doctor / Broken Format Detection)**: `katlux_dev_inspect({ scope: 'doctor' })` detects table-formatted headers (like `DEBT-038`), invalid statuses, missing sections, and `INDEX.md` desyncs; `repair: true` normalizes them without losing content.
- [ ] **Archive Completeness**: `katlux_dev_inspect({ scope: 'archive' })` lists all files under `todo/archive/**`, including malformed or name-only legacy files tagged as `[legacy format]`.
- [ ] **Installation Page Separation**: `apps/showcase/pages/home/install.vue` includes `@katlux/mcp@alpha` in `1. Install Full Ecosystem`, fixes the `0.1.0-alpha.24` version pins, and presents `@katlux/dev-mcp` in a separate opt-in section.
- [ ] `.agents/rules/rules.md` updated (once `@katlux/dev-mcp` is active) to prohibit direct `write_file`/`edit_file` on `todo/**` in favor of `katlux_dev_task`.
- [ ] `npm run ai:test` and `npm run ai:check` pass across the monorepo.

---

## 4. Verification
- `npm run ai:test -- packages/katlux-dev-mcp/`
- `npm run ai:check`
