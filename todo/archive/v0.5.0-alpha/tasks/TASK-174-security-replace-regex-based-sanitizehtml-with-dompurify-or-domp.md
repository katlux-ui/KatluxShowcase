# [TASK-174] SECURITY: Replace regex-based sanitizeHtml with SSR-safe strict SVG/HTML allowlist

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:53.563Z
- **Updated**: 2026-11-28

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

## 3. Notes

Wave 3 (Toolkit XSS Hardening) — Architectural constraint (Priorities 1, 2 & 4): Do NOT use browser-only `DOMParser` (absent in Node/Cloudflare Workers SSR) or `jsdom`/`isomorphic-dompurify` (bloats server bundle and breaks Edge CPU/memory limits). Reconstruct sanitized output strictly from an allowlist of safe SVG/HTML tags and presentation/geometry attributes.

---

## 4. Acceptance Criteria

- [x] Replace the regex-based sanitizeHtml implementation with a strict allowlist (implemented as an SSR-safe, zero-DOM tokenizer/reconstructor instead of DOMPurify/DOMParser per architectural constraint above).
- [x] Add unit tests covering attribute-without-space (onload=...), nested tag reconstruction (<scr<script>...), and other common XSS payloads.
- [x] Implement an SSR-safe, zero-DOM strict allowlist SVG/HTML tokenizer/reconstructor that runs identically in Browser, Node SSR, and Cloudflare Workers without browser-only DOMParser or heavy jsdom server dependencies.
- [x] Verify dangerous SVG/HTML vectors (<svg viewBox="0 0 1 1"onload=...>, <scr<script>ipt>, <foreignObject>, external/javascript: <use href>, and entity-encoded attributes) are neutralized during both SSR rendering and client hydration.
