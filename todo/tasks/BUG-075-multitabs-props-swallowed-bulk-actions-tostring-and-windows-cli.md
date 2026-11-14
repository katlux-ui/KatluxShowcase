# BUG-075: Toolkit Component Architecture: `<MultiTabs>` Swallowing Declared Props, Removed Event Contracts Without Aliases, Production-Unsafe `fn.toString()` in `KBulkActions`, and Windows CLI `spawn EINVAL`

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Broken Components, Production Minification Bug & CLI Failure) |
| **Package** | `@katlux/toolkit`, `@katlux/mcp` |
| **Subsystem** | Components (`MultiTabs`, `KBulkActions`), CLI (`bin/cli.mjs`), Event Contracts |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/components/KMultiTabs/MultiTabs.global.vue`<br>`packages/katlux-toolkit/src/runtime/components/KBulkActions/KBulkActions.logic.ts`<br>`packages/katlux-toolkit/bin/cli.mjs`<br>`packages/katlux-toolkit/src/runtime/components/KDataIterator/KDataIterator.logic.ts`<br>`packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.global.vue`<br>`packages/katlux-toolkit/src/runtime/components/KGantt/KGantt.global.vue` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

Audit of toolkit components and CLI tooling identified several high-impact architecture and environment defects:

1. **`<MultiTabs>` Alias Swallows `modelValue` and Declared Props (`MultiTabs.global.vue:6, 23`)**:
   - In `MultiTabs.global.vue`:
     ```typescript
     defineProps(KMultiTabsDefaultProps)
     const emit = defineEmits(['update:modelValue'])
     ...
     <template lang="pug">
     KMultiTabs(ref="kMultiTabsRef" v-bind="$attrs" @update:modelValue="emit('update:modelValue', $event)")
     ```
   - In Vue 3, all props declared in `defineProps` are excluded from `$attrs`.
   - The template only passes `v-bind="$attrs"`, **omitting `v-bind="$props"`**!
   - As a result, `modelValue`, `tabs`, and all declared props passed to `<MultiTabs>` are swallowed and never reach `<KMultiTabs>`, causing the component to render an empty default view.
2. **`KBulkActions` Visible Predicate Uses `fn.toString()` Which Breaks in Production Minification (`KBulkActions.logic.ts:90-95`)**:
   - In `KBulkActions.logic.ts`:
     ```typescript
     const fnStr = action.visible.toString()
     const paramMatch = fnStr.match(/^(?:async\s*)?(?:function\s*\w*\s*)?\(([^)]*)\)/) || fnStr.match(/^(?:async\s*)?([a-zA-Z0-9_$]+)\s*=>/)
     const paramName = paramMatch ? paramMatch[1].trim().split(/[\s,]+/)[0] : ''
     if (['rows', 'items', 'selection', 'records'].includes(paramName)) {
         isBulkPredicate = true
     }
     ```
   - Code inspections checking function parameter names by string parsing are completely broken in production builds!
   - When Terser or esbuild minifies `(rows) => ...` into `(e) => ...` or `(a) => ...`, `paramName` will never match `'rows'` or `'items'`. Bulk actions dynamically hide or fail to render in production builds.
3. **`katlux mcp` Command Fails with `EINVAL` on Windows (`bin/cli.mjs:64, 97`)**:
   - In `packages/katlux-toolkit/bin/cli.mjs`:
     ```javascript
     const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
     const child = spawn(npxCmd, mcpArgs, { stdio: 'inherit' })
     ```
   - Following CVE-2024-27980, modern Node.js versions (Node 18.20.2+, 20.12.2+, 21.7.2+) strictly forbid spawning `.cmd` or `.bat` executables on Windows without `shell: true`.
   - Running `npx @katlux/toolkit mcp` on Windows throws unhandled `spawn EINVAL`.
4. **Events Removed Without Backwards-Compatible Aliases (`commit 58d169e`)**:
   - Commit `58d169e` removed legacy events (`update:page`, `page-change`, `search-change` from `KDataIterator`, `change` from `KDatePicker` and `KTreePicker`, `task-change` from `KGantt`) without maintaining backward-compatible event aliases or deprecation notices. Existing consumers listening to `@page-change` or `@change` silently receive no events.

---

## 2. Root Cause Analysis

### 2.1. Incomplete Prop Forwarding in Wrapper Component
Wrapper aliases in Vue 3 must forward both `$props` and `$attrs`: `v-bind="{ ...$props, ...$attrs }"`.

### 2.2. Antipattern: String Inspection of Function Source
Relying on `fn.toString()` to inspect parameter names is brittle and fundamentally incompatible with minifiers, bundlers, and transpilers. Action declarations must support explicit `scope: 'bulk' | 'row'` or inspect arguments at invocation time.

### 2.3. Node.js Security Hardening on Windows Subprocesses
Node.js security patches require `shell: true` when launching `.cmd` files via `child_process.spawn`.

---

## 3. Implementation Requirements

1. **Forward All Props in `<MultiTabs>` Wrapper (`MultiTabs.global.vue`)**:
   - Update template to pass `v-bind="{ ...$props, ...$attrs }"`.
   - Add unit test verifying that `v-model` and `tabs` are correctly received by `<KMultiTabs>`.
2. **Replace Parameter Name Sniffing with Runtime `Array` Proxy Detection (`KBulkActions.logic.ts`)**:
   - Remove `action.visible.toString()` regex sniffing without adding extra props (`scope` / `isBulk`) to `IKDatatableAction`.
   - Probe single-argument `visible` predicates with a single `Array` Proxy (`Reflect.has(Array.prototype, prop) || prop === 'length' || /^\d+$/.test(prop)`): array-only access evaluates the selection as a bulk predicate, while any non-array property access filters per-row.
3. **Add `shell: true` for Windows `spawn` in CLI (`bin/cli.mjs`)**:
   - In `runCli`, pass `shell: process.platform === 'win32'` to `spawn(npxCmd, mcpArgs, { stdio: 'inherit', shell: process.platform === 'win32' })`.
4. **Restore Event Aliases with Deprecation Warnings**:
   - Emit both canonical `update:*` events and legacy `@page-change`, `@change` events with a deprecation warning in dev mode.

---

## 4. Verification & Testing Criteria

- [x] Wrapper test: Render `<MultiTabs v-model="active" :tabs="tabList" />`; verify tabs render correctly and `modelValue` updates.
- [x] Minification test: Test `getApplicableRows` with a minified predicate `a => a.length > 0`; verify it functions as a bulk predicate.
- [x] Windows CLI test: Verify `resolveMcpCommand` and `spawn` execute with `shell: true` on Windows platform.
- [x] Event compatibility test: Verify `KDataIterator` emits both `update:page` and `page-change`.
- [x] Run full test suite: `npm run ai:test`.

