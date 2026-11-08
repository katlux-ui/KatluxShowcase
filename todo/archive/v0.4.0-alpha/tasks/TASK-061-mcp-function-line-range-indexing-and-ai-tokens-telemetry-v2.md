# [TASK-061] Katlux MCP & Toolkit: Function Line-Range Indexing (`[Lstart-Lend]`), Anti-Staircase Read Rules & Antigravity 2.0 `tokens` Telemetry Upgrade

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / AI Context Efficiency & Token Telemetry)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp`, `@katlux/toolkit` (`packages/katlux-mcp/src/introspection/analyzers/typeAnalyzer.ts`, `packages/katlux-mcp/src/tools/inspectProject.ts`, `packages/katlux-toolkit/bin/ai-tokens.mjs`, `.agents/rules/rules.md`)
- **Related Tasks**: `[TASK-057]`, `[TASK-059]`, `[TASK-060]`
- **Assignee**: Unassigned

---

## 1. Objective

Address the top remaining AI token bottlenecks and telemetry blind spots discovered via `npx @katlux/toolkit tokens`:
1. **Eliminate Blind `grep -n` & Staircase `read_file` Loops (`~35k–50k tokens/session` saved)**: Index standalone and exported function declarations (`function foo()`, `export async function bar()`, `export const baz = () =>`) with exact `[lineStart-lineEnd]` ranges and parameter/return signatures in `@katlux/mcp`, so AI agents can jump directly to the exact line range of any function in a single `read_file` call instead of running `grep -n` or making 10–40 sequential 30-line staircase reads.
2. **Upgrade `npx @katlux/toolkit tokens` (`bin/ai-tokens.mjs`) for Antigravity 2.0 Transcripts**: Map Antigravity 2.0 `type: "GENERIC"` tool response steps back to their originating `PLANNER_RESPONSE.tool_calls` (`read_file` → `VIEW_FILE`, `run_command` → `RUN_COMMAND`, `edit_file`/`write_file` → `CODE_ACTION`, `call_mcp_tool` → `MCP_TOOL`), include `thinking` + `tool_calls` payloads when `step.content === ""`, prefer `transcript_full.jsonl` when available, and filter out trivial `< 6 step` ping sessions from weekly `--report` task averages.
3. **Refine `.agents/rules/rules.md` Navigation Guidelines**: Update the surgical read rule to prohibit "staircase micro-reads" (multiple consecutive 30-line reads on the same file) in favor of querying `katlux_inspect_project` for `[lineStart-lineEnd]` first, then reading the target function in a single bounded call (`30–120 lines`).

---

## 2. Deliverables & Architecture

### 2.1 Standalone Function & Method Line-Range Indexing (`@katlux/mcp`)
1. **Data Model (`packages/katlux-mcp/src/introspection/types.ts`)**:
   - Extend `ITypeFact['kind']` to `'class' | 'interface' | 'type' | 'enum' | 'function'`.
   - Add optional `signature?: string` (e.g., `(index: IWorkspaceIndex, format: 'text' | 'json'): string`) to `ITypeFact`.
2. **Function Extraction (`packages/katlux-mcp/src/introspection/analyzers/typeAnalyzer.ts`)**:
   - Extract top-level functions (`export function`, `export async function`, `function`, and top-level `export const fn = (...) => { ... }`) in `.ts`, `.js`, `.mjs`, and `<script>` blocks of `.vue` files.
   - Compute exact 1-based `lineStart` and brace-balanced `lineEnd` (`[Lstart-Lend]`), plus concise parameter/return signature and `@deprecated` JSDoc tags.
   - Also populate `lineStart` and `lineEnd` on class methods (`IProjectMember`) where applicable.
3. **Surfacing in `katlux_inspect_project` (`packages/katlux-mcp/src/tools/inspectProject.ts`)**:
   - **`scope: 'types'`**: Include functions alongside classes/interfaces/types with their exact `[Lstart-Lend]` range and signature (e.g., `fn handleOverview(index: IWorkspaceIndex, format: 'text' | 'json'): string [L192-L297]`).
   - **`scope: 'slice'`**: When `target` matches a file, function name, or symbol, list matched functions under `Types, Classes & Functions:` with `[Lstart-Lend]` so the AI knows the exact line span to read or edit.

### 2.2 Antigravity 2.0 Telemetry Upgrade (`packages/katlux-toolkit/bin/ai-tokens.mjs`)
1. **`GENERIC` Step Attribution**:
   - Track the queue of `step.tool_calls` from each `PLANNER_RESPONSE` step.
   - When the subsequent step has `type === 'GENERIC'`, shift the corresponding tool call from the queue and classify the step into:
     - `VIEW_FILE` (`read_file`, `view_file`)
     - `RUN_COMMAND` (`run_command`, `manage_task`)
     - `CODE_ACTION` (`edit_file`, `write_file`, `replace_file_content`, `multi_replace_file_content`, `write_to_file`)
     - `MCP_TOOL` (`call_mcp_tool`, `mcp_*`, `katlux_*`)
     - `GREP_SEARCH` (`grep_search`)
     - `LIST_DIRECTORY` (`list_dir`, `find_by_name`)
2. **Full Payload Accounting (`transcript_full.jsonl` & `PLANNER_RESPONSE`)**:
   - Prefer reading `.system_generated/logs/transcript_full.jsonl` (falling back to `transcript.jsonl`) so fields marked in `truncated_fields` are not undercounted.
   - In `PLANNER_RESPONSE` steps, include `step.thinking` and `step.tool_calls` character lengths even when `typeof step.content === 'string'` is `""` (empty string).
3. **Real Task Filtering in `--report`**:
   - Exclude trivial `< 6 step` ping/hello conversations from the weekly `TASKS` and `AVG TOKENS` calculations in `--report` (or display trivial sessions separately) so Week-over-Week (WoW) trends reflect real engineering tasks.

### 2.3 Anti-Staircase Read Rule (`.agents/rules/rules.md`)
- Update Section 6 (`Surgical File Reads & Strict Token Conservation`) in [`.agents/rules/rules.md`](file:///home/cagatay/Desktop/projects/KatluxShowcase/.agents/rules/rules.md) to instruct AI agents:
  - Query `katlux_inspect_project` (`scope: 'slice'` or `scope: 'types'`) first to obtain exact `[Lstart-Lend]` ranges of functions, classes, components, and routes.
  - Read the complete function range (`30–120` lines) in **one single `read_file` call** instead of chaining 4–8 sequential 30-line "staircase reads" on the same file.

---

## 3. Acceptance Criteria

- [x] `typeAnalyzer.ts` extracts top-level functions with accurate 1-based `lineStart` and `lineEnd` (`[Lstart-Lend]`) and concise signatures.
- [x] `katlux_inspect_project` surfaces function `[Lstart-Lend]` ranges in both `scope: 'types'` and `scope: 'slice'`.
- [x] `bin/ai-tokens.mjs` accurately categorizes Antigravity 2.0 `GENERIC` tool outputs into `view_file / read_file`, `run_command Outputs`, `Code Edit / Write`, and `MCP Tools` (eliminating the false `69% Other Metadata` bucket).
- [x] `bin/ai-tokens.mjs --report` filters out `< 6 step` trivial sessions from task averages and accounts for `thinking` + `tool_calls` in `PLANNER_RESPONSE`.
- [x] Unit tests added in `packages/katlux-mcp/tests/inspectProject.spec.ts` verifying function `[Lstart-Lend]` extraction and surfacing.

---

## 4. Verification
- `npm run ai:check`
- `npm run ai:test -- packages/katlux-mcp/tests/inspectProject.spec.ts`
- `npx @katlux/toolkit tokens` and `npx @katlux/toolkit tokens --report`

