# [TASK-262] Index CSS/SCSS class selectors, token consumption, and style usage edges in @katlux/mcp-core

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/introspection/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:39:04.150Z
- **Updated**: 2026-12-16
- **Closed At**: 2026-12-16T23:56:55.539Z

---

## 1. Objective

Standalone .css and .scss analysis in packages/katlux-mcp-core/src/introspection/scanner/factExtractor.ts:259-268 only extracts --token: declarations, ignoring CSS class selectors, var(--token) consumptions, and SCSS $variables/@mixins. As a result, Core cannot distinguish where a CSS token or class is defined versus where it is consumed across stylesheets and Vue components, nor detect unused classes or undefined tokens.

---

## 2. Scope & Requirements

- Extend stylesheet and Vue <style> extraction in packages/katlux-mcp-core/src/introspection/scanner/factExtractor.ts and componentAnalyzer.ts to separate --token definitions from var(--token) usages and extract .class selectors and SCSS $variables/@mixins
- Link style definition-to-consumer edges and surface undefined token / unused class diagnostics in packages/katlux-mcp-core/src/introspection/graph.ts

---

## 3. Acceptance Criteria

- [x] Standalone .css and .scss files extract class selectors, var(--token) references, and SCSS $variables/@mixins alongside --token: declarations.
- [x] Vue SFC and stylesheet facts distinguish CSS token definitions (--token:) from token consumptions (var(--token)) with line numbers in ProjectGraph.
- [x] katlux_inspect_project slice on a CSS class or --token reports both where it is defined and all components/stylesheets consuming it, flagging undefined tokens or unused scoped classes.
- [x] Unit tests cover standalone SCSS/CSS files, Vue SFC scoped styles, dynamic :class bindings, and undefined token warnings.
