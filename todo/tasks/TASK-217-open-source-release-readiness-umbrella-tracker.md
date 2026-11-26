# [TASK-217] Open-Source Release Readiness (Umbrella Tracker)

- **Status**: `[ ] TODO`
- **Priority**: `P0 (Critical)`
- **Type**: `TASK`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:19:50.015Z

---

## 1. Objective

There are ~65 new audit and readiness tasks (BUG-123 and TASK-134 through TASK-216) required before open-sourcing the repository. Managing them individually without a parent tracker makes it hard to coordinate phases, track progress, and verify overall release readiness.

---

## 2. Scope & Requirements

Umbrella tracking task grouping the open-source readiness tasks into five execution phases:
1. Security & Hardening: TASK-134, TASK-135, TASK-136, TASK-141, TASK-142, TASK-143, TASK-144, TASK-174, TASK-176, TASK-178, TASK-179, TASK-180, TASK-181, TASK-182, TASK-210, TASK-211, TASK-215
2. DataProvider, Encryption & Caching: TASK-137, TASK-139, TASK-147, TASK-148, TASK-149, TASK-151, TASK-152, TASK-153, TASK-154, TASK-157, TASK-158, TASK-159, TASK-160, TASK-161, TASK-162, TASK-164, TASK-199, TASK-208, TASK-212, TASK-213, TASK-214
3. UI Components & Showcase: TASK-165, TASK-166, TASK-167, TASK-168, TASK-169, TASK-170, TASK-171, TASK-172, TASK-173, TASK-175, TASK-186
4. CI, Testing & Coverage: TASK-183, TASK-184, TASK-189, TASK-190, TASK-191, TASK-193, TASK-209, TASK-216
5. Docs, Packaging & Windows: BUG-123, TASK-146, TASK-187, TASK-188, TASK-207

---

## 3. Acceptance Criteria

- [ ] All Security & Hardening tasks (TASK-134–136, TASK-141–144, TASK-174, TASK-176, TASK-178–182, TASK-210–211, TASK-215) are resolved and verified.
- [ ] All DataProvider, Encryption & Caching tasks (TASK-137, TASK-139, TASK-147–154, TASK-157–162, TASK-164, TASK-199, TASK-208, TASK-212–214) are resolved and verified.
- [ ] All UI Components & Showcase tasks (TASK-165–173, TASK-175, TASK-186) are resolved and verified.
- [ ] All CI, Testing & Coverage tasks (TASK-183–184, TASK-189–191, TASK-193, TASK-209, TASK-216) are resolved and verified.
- [ ] All Docs, Packaging & Windows tasks (BUG-123, TASK-146, TASK-187–188, TASK-207) are resolved and verified.
- [ ] Full check suite (npm run ai:check and npm run ai:test) passes with zero regressions.
