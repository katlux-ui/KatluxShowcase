# [TASK-112] Create Preset Validation Tool for Built-in and 3rd-Party Custom Presets

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: tests/toolkit/**, presets/**
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T18:03:56.746Z
- **Updated**: 2026-12-22

---

## 1. Objective

There is currently no automated tool or contract test suite to validate that built-in or 3rd-party custom presets developed in the Showcase application are structurally valid, mount cleanly, and preserve WAI-ARIA/keyboard behavior.

---

## 2. Scope & Requirements

Create a preset validation tool / contract test suite (e.g. tests/toolkit/preset-contract.test.ts + npm script) that can run against all built-in presets as well as any 3rd-party custom preset developed inside the Showcase application.

---

## 3. Acceptance Criteria

- [ ] Create a reusable preset contract/validation test tool that discovers built-in presets and accepts a target 3rd-party custom preset (e.g. via KATLUX_PRESET env var or CLI/script).
- [ ] Validate preset structure, metadata, CSS tokens/variables, and icon mappings for any targeted preset.
- [ ] Verify core interactive K* components mount with zero Vue/console warnings and preserve required WAI-ARIA roles/attributes and keyboard navigation under the tested preset.
- [ ] Document how 3rd-party preset authors can run the preset validation tool inside the Showcase app.
