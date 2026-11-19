# [TASK-108] Tag All Workspace-Derived Tool Outputs as Untrusted & Add Security Unit Tests

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/mcp-core, @katlux/mcp-helper, @katlux/mcp-workflow
- **Type**: `BUG`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

BUG-112 (Part 4/4): inspectProject.ts:216 omits scope === 'tests' from includesSourceCode. Additionally, katlux_validate_code (when reading workspace files via filePath), katlux_workflow_inspect (returning raw markdown from todo/**), and katlux_batch (which strips _meta from batched sub-calls) do not attach _meta: { untrustedWorkspaceContent: true, contentOrigin: 'workspace' } and annotations: { audience: ['assistant'] }.

---

## 2. Scope & Requirements

- Include scope === 'tests' in includesSourceCode in packages/katlux-mcp-core/src/tools/inspectProject.ts (L216).
- Attach annotations and _meta untrustedWorkspaceContent tags in validateCode.ts, workflowInspect.ts, and batch.ts.
- Add unit tests covering confinement, redaction, ReDoS, and untrusted-tagging invariants.

---

## 3. Acceptance Criteria

- [x] Consistently tag all workspace-derived tool outputs as untrusted: include scope === 'tests' in includesSourceCode in packages/katlux-mcp-core/src/tools/inspectProject.ts (L216), attach annotations: { audience: ['assistant'] } and _meta: { untrustedWorkspaceContent: true, contentOrigin: 'workspace' } to katlux_validate_code (when filePath / workspace files are read), katlux_workflow_inspect, and katlux_batch (whenever any batched sub-call carries untrustedWorkspaceContent: true), and add unit tests covering all confinement, redaction, ReDoS, and untrusted-tagging invariants.
