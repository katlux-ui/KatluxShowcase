# [BUG-095] Negation Over Candidate Supersets: `contains`/`like`/`between` Have No Inverse (`nor`/`nand` Evaluated Un-negated) & Trigram `nin` Drops Candidates

- **Status**: `[~] IN PROGRESS`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/searchIndex/searchIndexTypes.ts`, `searchIndexEvaluator.ts`, `CSearchIndex.ts`)
- **Type**: `Bugfix`
- **Related Tasks**: TASK-079
- **Assignee**: Unassigned
- **Updated**: 2026-11-18

---

## 1. Objective

Re-evaluation of *'negation gives wrong results over candidate supersets (nand/nor)'*. BUG-066 fixed the reported range case by De Morgan-ing the AST (`compileSearchFilterEvaluator`, searchIndexEvaluator.ts L345-355) and inverting operators (`invertFilterOperator`, searchIndexTypes.ts L54-87), and `nor:[salary >= 82000]` is covered by a test. The approach still has holes:

- `invertFilterOperator` returns the operator **unchanged** by default (L84-85). `contains`, `like` and `between` have no inverse (`EDataFilterOperator` has no NotContains/NotBetween), so `nor:[{contains name 'eli'}]` / `nand:[...between...]` are evaluated as the *un-negated* predicate — inverted semantics, not just a superset error.
- `buildBlindIndexCheck` scalar-substring `nin` path (searchIndexEvaluator.ts L259-285) returns `isIn` (=false for nin) when trigrams match an undecrypted row — trigrams are a superset, so legitimate non-matching rows are dropped and verification cannot re-add them.
- Stage-2 `verifyDecryptedRows` can only remove rows, so any false negative introduced by stage 1 (above) is unrecoverable.
- There are no tests for `negateFilterNode` / `invertFilterOperator` at all.

---

## 2. Scope & Requirements

- Add an explicit NOT/negation node (or tri-state `true | false | 'maybe'` stage-1 evaluation) instead of operator inversion for leaves without an exact complement (`contains`, `like`, `between`, scalar `in`/`nin` substring).
- Rule: under negation, any predicate that is only a candidate superset (trigram, bucket) must evaluate to 'maybe' (keep row) so stage-2 verification decides; exact predicates (blind-index eq/in) may be negated directly.
- Fix the scalar-substring `nin` branch to keep trigram-matching undecrypted rows as candidates.
- Ensure `filterRequiresPostVerification` returns true for any negated candidate-capable branch (nand/nor wrappers).
- Add unit + randomized equivalence tests (see criteria) and a bug-066-style regression for `nor:[contains]` and `nand:[between]`.

---

## 3. Notes

Re-evaluation 2026-11-18 (item 3 of the Turkish evaluation). Status: PARTIALLY SOLVED — range/bucket and equality negation fixed by BUG-066 (`nor:[salary >= 82000]` keeps the 76,000 row; bug-066 spec §4). This task covers the remaining non-invertible operators.

---

## 4. Acceptance Criteria

- [x] `nor`/`nand` over `contains`, `like` and `between` leaves return correct results in `CSearchIndex.createFilterEvaluator` (matches `evaluateFilter` ground truth) for both decrypted and undecrypted rows.
- [x] `invertFilterOperator`/`negateFilterNode` no longer silently return a non-inverted operator; non-invertible leaves are wrapped in an explicit NOT node.
- [x] Under negation, stage-1 candidate checks treat a false-positive-capable predicate as 'maybe' so no true match is dropped; stage-2 verification removes the extras.
- [x] A randomized equivalence test (random trees of and/or/nand/nor over eq, in, nin, contains, like, range, between on indexed/bucketed/plain fields) proves stage-1 + verify ≡ plaintext `evaluateFilter`.
- [x] Dedicated unit tests exist for `negateFilterNode` / `invertFilterOperator` (currently none).
