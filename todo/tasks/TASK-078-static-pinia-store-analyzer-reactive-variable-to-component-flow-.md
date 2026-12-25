# [TASK-078] Static Pinia Store Analyzer & Reactive Variable-to-Component Flow Indexing in `@katlux/mcp-core`

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/introspection/**`)
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-12-22

---

## 1. Objective

Currently, `@katlux/mcp-core` only indexes Pinia stores at the file/export and auto-imported `use*` call level (`graph.ts` and `vueCompositionAnalyzer.ts`), without parsing `defineStore` bodies (Setup or Options stores) to extract `state`, `getters`, and `actions` with `[Lstart-Lend]` line ranges, or tracking which components read/mutate specific store members (`store.member` or `storeToRefs`). Additionally, while `typeAnalyzer.ts` extracts top-level `computed` and `watch` declarations, it does not index top-level `ref` / `reactive` / `shallowRef` state variables, nor does it statically link `watch` callbacks to the reactive variables they mutate (`mutates: string[]`) and the child component template bindings (`:prop`, `v-model`) that consume them.

---

## 2. Scope & Requirements

1. **Pinia Store Analyzer (`storeAnalyzer.ts` / `typeAnalyzer.ts`)**:
   - Parse both Setup stores (`defineStore('id', () => { ... })`) and Options stores (`defineStore('id', { state, getters, actions })`) to extract store ID, state properties (`ref`, `reactive`, `shallowRef`), getters (`computed`), actions (`function` / arrow functions), and returned public members with `[Lstart-Lend]` ranges.
2. **Cross-File Store Member & `storeToRefs` Graph Linking (`vueCompositionAnalyzer.ts` & `graph.ts`)**:
   - Track `const store = useXStore()` and `const { a, b } = storeToRefs(store)` across `.vue` and `.ts` files, recording member accesses and action calls as graph edges (`file -> store#useXStore.member`) so `katlux_inspect_project(scope: "slice")` pinpoints all store consumers by line number.
3. **Static Intra-File Reactive Flow (`typeAnalyzer.ts` & `componentAnalyzer.ts`)**:
   - Extract top-level `ref`, `reactive`, and `shallowRef` declarations with `[Lstart-Lend]`.
   - Scan `watch` / `watchEffect` bodies for state mutations (`<var>.value = ...` or property assignments) into a compact `mutates: string[]` fact.
   - Correlate bound component props (`:prop`, `v-model`) with local reactive variables and store refs.
4. **Slice Output Formatting & Tests (`sliceCollector.ts`, `sliceRenderer.ts`, `packages/katlux-mcp-core/tests/`)**:
   - Surface store definitions, consumer member usages, and `watch -> mutates -> component prop` chains concisely within the ~800-token `slice` budget, backed by unit tests.

---

## 3. Notes

Architectural decision: Purely static analysis in `@katlux/mcp-core` (<5ms overhead, 100% branch coverage including unmounted `v-if` blocks and mid-refactor code). Do not use runtime browser crawling or dev-server reactivity hooks.

---

## 4. Acceptance Criteria

- [ ] Setup and Options Pinia stores (`defineStore`) are indexed with exact `[Lstart-Lend]` ranges for `state`, `getters`, `actions`, and internal watchers.
- [ ] Cross-file Pinia store member usages (`store.member`, `store.action()`) and `storeToRefs(store)` destructured bindings are linked in `ProjectGraph` and surfaced in `katlux_inspect_project(scope: "slice")`.
- [ ] Top-level `ref`, `reactive`, and `shallowRef` declarations are extracted with `[Lstart-Lend]` ranges, and `watch` / `watchEffect` facts include static `mutates: string[]` targets.
- [ ] Vue template bound props (`:prop`, `v-model`) are correlated with declared script state/computed/store bindings in `slice` output without exceeding the ~800-token output cap.
- [ ] Unit tests in `packages/katlux-mcp-core` cover Setup/Options Pinia stores, cross-file `storeToRefs` usages, and static `watch` -> mutation -> component prop linking, and `npm run ai:check` passes cleanly.
