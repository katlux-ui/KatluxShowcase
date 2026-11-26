# [TASK-174] SECURITY: Replace regex-based sanitizeHtml with DOMPurify or DOMParser allowlist to prevent XSS

- **Status**: `[ ] TODO`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.5.0-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:53.563Z
- **Updated**: 2026-11-26

---

## 1. Objective

`sanitizeHtml`, which protects the only `v-html` usage (`KIcon`), is implemented using regular expressions and can be bypassed.

In live testing:
- `<svg viewBox="0 0 1 1"onload=alert(1)>` (no space between attributes) passed through unchanged.
- Nested `<scr<script>…ipt>` became a valid `<script>` tag after regex stripping.

If icon content comes from user input, this results in XSS.

Affected files: `packages/katlux-toolkit/src/runtime/utils/sanitize.ts`, `presets/default/components/KIcon/KIcon.vue:5`

---

## 2. Scope & Requirements

`packages/katlux-toolkit/src/runtime/utils/sanitize.ts`, `presets/default/components/KIcon/KIcon.vue:5`

---

## 3. Acceptance Criteria

- [ ] Replace the regex-based sanitizeHtml implementation with DOMPurify or a DOMParser-based strict allowlist.
- [ ] Add unit tests covering attribute-without-space (onload=...), nested tag reconstruction (<scr<script>...), and other common XSS payloads.
