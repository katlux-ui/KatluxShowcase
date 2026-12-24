# [TASK-250] Umbrella: Track uncompleted issues from November 25th evaluation

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Type**: `task`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T15:05:46.126Z
- **Updated**: 2026-12-18

---

## 1. Objective

Track all uncompleted and unfinished issues identified during the November 25th evaluation. This umbrella task groups the 9 bugs (BUG-124 through BUG-132) and 14 tasks (TASK-236 through TASK-249) added to todo/tasks/ so their completion can be monitored together.

---

## 2. Scope & Requirements

Track completion of BUG-124..BUG-132 and TASK-236..TASK-249 from the November 25th evaluation.

---

## 3. Notes

- Subtask `TASK-250-01`: Unify `KDatatable` and `KDataIterator` virtual dataset, selection, and pagination into headless logic layer (`todo/tasks/TASK-250-01-unify-kdatatable-and-kdataiterator-virtual-dataset-selection-and.md`).

---

## 4. Subtasks

- [x] **TASK-250-01**: Unify KDatatable and KDataIterator virtual dataset, selection, and pagination into headless logic layer (`[x] CLOSED`)
- [x] **TASK-250-02**: Emit update:currentPage and update:modelValue on urlPageParam navigation in controlled KPagination (`[x] CLOSED`)
- [x] **TASK-250-03**: Unify KDatatable virtual dataset, selection, and controlled pagination into headless logic layer (`[x] CLOSED`)
- [x] **TASK-250-04**: Unify KDataIterator virtual dataset, selection, and controlled pagination into headless logic layer (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [x] BUG-124: Fix options-object constructor recipes in encryption MCP manifest and extend recipe guard test
- [x] BUG-125: Embed PBKDF2 iterations in stream cipher header and restore legacy v1 310k decryption compatibility
- [x] BUG-126: Fix showcase docs classifying national IDs, SSNs, and phone numbers as high-entropy safe for blind indexing
- [x] BUG-127: Bound CTreeServerDataProvider._rangeCache with CLruMap to prevent unbounded cache growth
- [x] BUG-128: Enforce maxCachedBatches eviction during CAPIFlatClientDataProvider initial streaming
- [x] BUG-129: Fix duplicate selection and pagination event emissions in KDatatable and KDataIterator
- [x] BUG-130: Surface useVirtualDataset window fetch errors in KDatatable, KDataIterator, and KTree presets
- [x] BUG-131: Fix KDatePicker formatted string model losing format context in calendar highlight and input comparison
- [x] BUG-132: Route active BUG and DEBT items into their own sections in todo/INDEX.md
- [x] TASK-236: Return PBKDF2 iterations from CKeyManager derivations and support legacy 310k blind-index key migration
- [x] TASK-237: Add library-level edge/Cloudflare Workers PBKDF2 runtime limit handling and edge KDF constant in @katlux/providers
- [x] TASK-238: Add opt-in POST JSON-body query transport for encrypted server filters
- [x] TASK-239: Optimize client-side CSearchIndex indexing CPU time and memory footprint
- [x] TASK-240: Expose fetchAll opt-out prop across all 6 chart components and support reactive fetchAll in useChartData
- [x] TASK-241: Surface useChartData error state across all 6 chart components
- [x] TASK-242: Forward min/max bounds in KDatePicker and guard typed/preset dates against disabled bounds
- [x] TASK-243: Security: Gate workflow_task execution behind startup flag and set destructiveHint true
- [x] TASK-244: Security: Defer workspace indexing off MCP server startup and guard remaining JSON parses
- [x] TASK-245: Pin companion MCP plugins in katlux-ai-init generated configs and align setup docs
- [x] TASK-246: Verify and apply legacy @katlux/mcp npm deprecation and align MCP package dist-tags
- [x] TASK-247: Security: Close git config [include] bypass for filter.* and gpg.* rejection in runGit
- [x] TASK-248: Enforce coverage thresholds in release preflight (publish.mjs)
- [x] TASK-249: Fix static hardcoded passphrase and session token in /api/demoCryptoSession
