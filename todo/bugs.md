# Bugs Tracker

## Open Bugs
*None currently open.*

## Resolved Bugs

All bugs and audit defects resolved during Milestone `v0.2.0-alpha` have been migrated to the milestone archive:
👉 **[`todo/completed/milestone-v0.2.0-alpha.md`](milestone-v0.2.0-alpha.md#resolved-bugs--audit-remediation)**

Summary of resolved bug categories:
- **Default Preset Bulk Actions Alignment**: Synchronized `useState`, `presetCookie`, and `PresetResolver` across initial load and reactive updates.
- **Preset Synchronization & Modern Style Isolation**: Fixed multi-preset cookie race conditions and eliminated style leakage.
- **Chart Canvas Re-render & Lifecycle Leaks**: Fixed unmounted canvas redraw exceptions and infinite re-render loops.
- **Component State & Form Interactivity**: Fixed reactive input, combobox, datepicker, and tree state synchronization.
- **Provider, SSR Hydration & Caching Leaks**: Fixed multi-user cache boundaries, bounded in-memory eviction, and SSR security guards.

