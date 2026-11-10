# [DEBT-027] Resolve Monorepo Typecheck Errors (`useKatluxForm`, `KDatatable` Virtual Tests, MCP) & Enforce CI Typecheck Gate

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical / Build Stability & CI Gate)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/mcp`, `tests/`
- **Related Files**: `packages/katlux-toolkit/src/runtime/composables/useKatluxForm.ts:218, 253`, `packages/katlux-toolkit/src/runtime/composables/useKatluxForm.spec.ts:177, 286`, `tests/toolkit/KDatatable.virtual.test.ts:315, 369, 427`, `tests/toolkit/useKatluxForm.integration.test.ts:322, 420`, `packages/katlux-mcp/tests/tools.spec.ts`, `.github/workflows/`
- **Assignee**: Unassigned

---

## Description

The security and process audit highlighted that `npm run typecheck:all` fails on the `dev` branch with TypeScript errors, yet CI does not block PRs or releases on typecheck failures:

1. **`useKatluxForm` & Form Schema Type Errors (12 errors)**:
   - In `useKatluxForm.ts`:
     - Line 218: `Property 'error' does not exist on type '{ success: true; data: TOutput; } | { success: false; ... }'`. Discrimination on `res.success` is missing before accessing `res.error`.
     - Line 253: Type conversion between `StandardSchemaV1<unknown, TValues>` and `StandardSchemaV1<unknown, TOutput>`.
   - In `useKatluxForm.spec.ts` & `useKatluxForm.integration.test.ts`:
     - Missing properties on typed test objects (`eventDate.getFullYear`, `address.city`).
     - Generic `ZodLikeSchema<unknown>` assignment to `KatluxFormSchema<Record<string, unknown>>`.

2. **`KDatatable.virtual.test.ts` Mounting Props Type Mismatch (3 errors)**:
   - Lines 315, 369, 427: `mount(KDatatable, { props: { ... } })` fails typecheck because required component props (`rowActions`, `bulkActions`, `selectedRows`, `selectAll`) are marked mandatory in generated component typings.

3. **MCP Test Typings (`isError`) (10 errors)**:
   - `packages/katlux-mcp/tests/tools.spec.ts` references `isError` on tool results with incompatible types.

4. **CI Enforcement Gate**:
   - `npm run typecheck:all` is not currently a required blocking check in GitHub Actions/CI for PRs.

---

## Acceptance Criteria

1. **Fix `useKatluxForm` Type Discrimination**:
   - Narrow `res.success === false` properly before accessing `res.error.issues` in `useKatluxForm.ts`.
   - Fix type signatures in `useKatluxForm.spec.ts` and `useKatluxForm.integration.test.ts`.
2. **Fix `KDatatable.virtual.test.ts` Mounting Options**:
   - Provide default empty props or cast mount options so `KDatatable` mounting satisfies Vue Test Utils typings.
3. **Fix MCP Test Typings**:
   - Resolve `isError` type assertions in `katlux-mcp/tests/tools.spec.ts`.
4. **Clean `npm run typecheck:all`**:
   - Run `npm run typecheck:all` across all workspace packages and ensure 0 errors.
5. **CI Typecheck Gate**:
   - Ensure `npm run typecheck:all` runs in CI workflows and fails the build on any type error.
