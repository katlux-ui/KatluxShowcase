# [TASK-099] Unified DataProvider Locale Resolution: Instance Option, Project Configuration & Unset Fallback

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (packages/katlux-providers/**), @katlux/toolkit
- **Type**: `feature`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Currently ADataProvider.locale supports runtime mutation and platform $i18n fallback, but IDataProviderOptions is missing the locale property in its TypeScript definition and there is no project-level configuration tier. Locale resolution needs a clear 3-tier precedence: (1) instance option / runtime value, (2) project configuration, and (3) unset fallback (platform/i18n locale or system default).

---

## 2. Scope & Requirements

- Add locale?: string to IDataProviderOptions.
- Add project-level locale configuration support (e.g., app.config.ts / global provider config).
- Update ADataProvider.locale getter to resolve: instance _locale -> project configuration -> platform/i18n locale -> undefined.
- Add unit tests covering the 3-tier precedence and fallback behavior.

---

## 3. Acceptance Criteria

- [x] IDataProviderOptions includes locale?: string and ADataProvider accepts and applies it as an instance option.
- [x] Project-level locale configuration (e.g. app.config.ts / global provider config) is supported and used when no instance locale is set.
- [x] When both instance and project locale are unset, ADataProvider.locale falls back to the active platform/i18n locale (and undefined when unavailable), with unit tests covering the full precedence chain.
