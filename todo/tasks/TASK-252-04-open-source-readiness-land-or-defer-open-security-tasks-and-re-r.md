# [TASK-252-04] Open-source readiness: land or defer open security tasks and re-run security review

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Component / Package**: `@katlux/mcp-workflow`, `@katlux/mcp-core`, showcase server
- **Type**: `Security`
- **Related Tasks**: TASK-243, TASK-244, TASK-245, TASK-247, TASK-249
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:11.139Z

---

## 1. Objective

Several open security tasks affect the MCP packages and the showcase server. They must be completed, or consciously deferred with written rationale, before the repository goes public.

---

## 2. Scope & Requirements

- Complete or defer with rationale: TASK-243, TASK-244, TASK-245, TASK-247, TASK-249.
- Re-run the MCP security review (path confinement, command execution, secret redaction) against final code.
- Confirm showcase demo endpoints expose no real secrets and are clearly labelled demo-only.

---

## 3. Acceptance Criteria

- [ ] TASK-243, TASK-244, TASK-245, TASK-247 and TASK-249 closed or deferred with written rationale
- [ ] MCP security review re-run on final code with findings resolved
- [ ] Showcase demo endpoints verified secret-free and labelled demo-only
