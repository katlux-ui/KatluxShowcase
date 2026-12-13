import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { clearWorkspaceIndexCache, setTestServerRoot } from '@katlux/mcp-core'
import {
	analyzeTaskConcerns,
	enforceOneTaskOneConcernGate,
	handleWorkflowInit,
	handleWorkflowTask,
	type IParsedTask
} from '../src/index.js'

function makeTask(overrides: Partial<IParsedTask> = {}): IParsedTask {
	return {
		id: 'TASK-001',
		prefix: 'TASK',
		numericId: 1,
		title: 'Focused single-concern task',
		filePath: '/tmp/todo/tasks/TASK-001-focused.md',
		relPath: 'todo/tasks/TASK-001-focused.md',
		priority: 'P2 (Medium)',
		created: '2026-12-10',
		status: '[ ] TODO',
		statusIsCanonical: true,
		problem: 'Single isolated issue.',
		scope: '`packages/auth/src/jwt.ts`',
		acceptanceCriteria: [
			{ index: 0, checked: false, text: 'Verify JWT expiration in `packages/auth/src/jwt.ts`' }
		],
		extraSections: [],
		legacyFormat: false,
		formatIssues: [],
		backtickPaths: [],
		...overrides
	}
}

describe('analyzeTaskConcerns & enforceOneTaskOneConcernGate', () => {
	let root: string

	beforeEach(() => {
		clearWorkspaceIndexCache()
		root = mkdtempSync(join(tmpdir(), 'katlux-concern-gate-'))
		setTestServerRoot(root)
		writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'concern-gate-test' }))
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		clearWorkspaceIndexCache()
		if (existsSync(root)) rmSync(root, { recursive: true, force: true })
	})

	describe('single-concern tasks (allowed)', () => {
		it('allows a single primary package with its unit test, doc page, and skill companion', () => {
			const task = makeTask({
				title: 'Enforce strict token expiry check',
				component: '`@acme/auth-core` (`packages/acme-auth-core/**`)',
				problem: 'Expired refresh tokens are accepted when clock skew exceeds 5s.',
				scope: [
					'- `packages/acme-auth-core/src/jwt.ts`',
					'- `packages/acme-auth-core/tests/jwt.spec.ts`',
					'- `apps/docs/pages/auth.vue`',
					'- `.agents/skills/auth/SKILL.md`'
				].join('\n'),
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'Reject expired refresh tokens in `packages/acme-auth-core/src/jwt.ts`' },
					{ index: 1, checked: false, text: 'Add unit tests in `packages/acme-auth-core/tests/jwt.spec.ts`' },
					{ index: 2, checked: false, text: 'Update docs in `apps/docs/pages/auth.vue` and `.agents/skills/auth/SKILL.md`' },
					{ index: 3, checked: false, text: 'Verify npm run ai:check and npm run ai:test pass' }
				]
			})

			const analysis = analyzeTaskConcerns(task)
			expect(analysis.allowed).toBe(true)
			expect(analysis.primarySubsystems).toHaveLength(1)
			expect(enforceOneTaskOneConcernGate(task)).toBeNull()
		})

		it('allows a single-package repo feature spanning architectural layers on one topic', () => {
			const task = makeTask({
				title: 'Add session revocation endpoint',
				component: 'auth',
				problem: 'Sessions cannot be revoked before JWT expiry.',
				scope: [
					'- `src/types/auth.ts`',
					'- `src/services/auth.ts`',
					'- `src/routes/auth.ts`'
				].join('\n'),
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'Define auth revocation payload type in `src/types/auth.ts`' },
					{ index: 1, checked: false, text: 'Persist revoked auth token IDs in `src/services/auth.ts`' },
					{ index: 2, checked: false, text: 'Expose POST /auth/revoke route in `src/routes/auth.ts`' }
				]
			})

			const analysis = analyzeTaskConcerns(task)
			expect(analysis.allowed).toBe(true)
			expect(analysis.clusters).toHaveLength(1)
			expect(enforceOneTaskOneConcernGate(task)).toBeNull()
		})

		it('allows a 2-package shared API migration when all criteria target the same concept', () => {
			const task = makeTask({
				title: 'Remove legacyCursor and hasCursor from DataProviders and UI tables',
				component: '`@acme/providers`, `@acme/toolkit`',
				problem: '`legacyCursor` and `hasCursor` cause stale pagination state across providers and tables.',
				scope: 'Remove `legacyCursor` and `hasCursor` from `packages/providers/src/BaseProvider.ts` and `packages/toolkit/src/Table.vue`.',
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'Remove legacyCursor and hasCursor from BaseProvider subclasses' },
					{ index: 1, checked: false, text: 'Update Table component to drop legacyCursor and hasCursor bindings' },
					{ index: 2, checked: false, text: 'Update provider docs and tests removing legacyCursor specs' },
					{ index: 3, checked: false, text: 'npm run ai:check and npm run ai:test pass' }
				]
			})

			const analysis = analyzeTaskConcerns(task)
			expect(analysis.allowed).toBe(true)
			expect(analysis.clusters).toHaveLength(1)
		})

		it('allows a single-file UI component task with multiple feature facets', () => {
			const task = makeTask({
				title: 'Implement ColorPicker component',
				component: '`@acme/ui`',
				problem: 'Toolkit lacks a native color picker wrapper with preset swatches.',
				scope: '`packages/ui/src/components/ColorPicker.vue`',
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'Render native color input with hex and rgb v-model binding' },
					{ index: 1, checked: false, text: 'Support preset swatch grid with keyboard arrow navigation' },
					{ index: 2, checked: false, text: 'Expose WAI-ARIA labels and focus-visible ring via CSS tokens' }
				]
			})

			expect(analyzeTaskConcerns(task).allowed).toBe(true)
		})

		it('allows a single-file hardening fix whose title lists multiple checks on one target', () => {
			const task = makeTask({
				title: 'Security: Pin root, enforce timeout, and mark untrusted output in runCheck',
				component: '`@acme/workflow`',
				problem: 'runCheck runs without a timeout, allows subdirectory cwd, and returns raw output (`packages/workflow/src/taskRunner.ts`).',
				scope: '`packages/workflow/src/taskRunner.ts`',
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'Pin runCheck execution strictly to the workspace root' },
					{ index: 1, checked: false, text: 'Enforce a strict shell execution timeout and batch cap' },
					{ index: 2, checked: false, text: 'Mark error output returned to the assistant as untrusted content' },
					{ index: 3, checked: false, text: 'Execute completion scripts via SafeExec with pinned workspace root and strict timeout' }
				]
			})

			expect(analyzeTaskConcerns(task).allowed).toBe(true)
		})
	})

	describe('multi-concern & cross-subsystem tasks (blocked)', () => {
		it('blocks a task spanning 3+ unrelated monorepo packages even when under size caps', () => {
			const task = makeTask({
				title: 'Update auth, billing, and mailer internals',
				problem: 'Three unrelated package cleanups.',
				scope: [
					'- `packages/auth/src/token.ts`',
					'- `packages/billing/src/invoice.ts`',
					'- `packages/mailer/src/smtp.ts`'
				].join('\n'),
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'Rotate JWT signing keys in `packages/auth/src/token.ts`' },
					{ index: 1, checked: false, text: 'Fix invoice tax rounding in `packages/billing/src/invoice.ts`' },
					{ index: 2, checked: false, text: 'Configure SMTP retry backoff in `packages/mailer/src/smtp.ts`' }
				]
			})

			const error = enforceOneTaskOneConcernGate(task)
			expect(error).toContain('One-task-one-concern gate blocked')
			expect(error).toContain('3 distinct subsystems')
		})

		it('blocks a bundled task across unrelated repo areas (scripts and todo) with disjoint criteria', () => {
			const task = makeTask({
				title: 'Fix test runner 0-test exit, archive stale debt, and scan dist for secrets',
				component: '`scripts/`, `todo/`',
				problem: 'Three hygiene gaps: (1) scripts/ai-test.mjs exits 0 on 0 tests; (2) todo/INDEX.md lists closed debt; (3) secret scan skips dist/.',
				scope: [
					'- scripts/ai-test.mjs (lines 65-67)',
					'- todo/INDEX.md and closed debt archival',
					'- Security secret scanner'
				].join('\n'),
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'scripts/ai-test.mjs --changed warns or exits non-zero when 0 tests ran' },
					{ index: 1, checked: false, text: 'Archive closed debt entry and repair todo/INDEX.md reporting' },
					{ index: 2, checked: false, text: 'Extend secret scanner to inspect compiled dist/ bundle output' }
				]
			})

			const error = enforceOneTaskOneConcernGate(task)
			expect(error).toContain('One-task-one-concern gate blocked')
			expect(error).toContain('disjoint concern clusters')
		})

		it('blocks a single-package repo task touching 3 unrelated feature directories', () => {
			const task = makeTask({
				title: 'Refactor JWT auth, Stripe webhooks, and SMTP queue',
				component: 'backend',
				problem: 'Assorted backend updates.',
				scope: 'src/auth/jwt.ts, src/billing/stripe.ts, src/email/smtp.ts',
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'Implement JWT refresh token rotation in src/auth/jwt.ts' },
					{ index: 1, checked: false, text: 'Add Stripe webhook signature verification in src/billing/stripe.ts' },
					{ index: 2, checked: false, text: 'Configure SMTP retry backoff queue in src/email/smtp.ts' }
				]
			})

			const error = enforceOneTaskOneConcernGate(task)
			expect(error).toContain('One-task-one-concern gate blocked')
		})

		it('counts bare (unbackticked) slash paths toward the max scope files gate', () => {
			const bareFiles = Array.from({ length: 9 }, (_, i) => `- src/mod/file${i + 1}.ts`).join('\n')
			const task = makeTask({
				scope: bareFiles,
				acceptanceCriteria: [{ index: 0, checked: false, text: 'Single check' }]
			})

			const error = enforceOneTaskOneConcernGate(task)
			expect(error).toContain('9 referenced files (max: 8)')
		})

		it('blocks an umbrella tracker bundling disjoint topics without file paths', () => {
			const task = makeTask({
				title: 'Address evaluation findings (Umbrella Tracker)',
				problem: [
					'Umbrella tracker:',
					'| Sub-Task | Scope | Focus |',
					'| :--- | :--- | :--- |',
					'| A | e2e | Remove visibility guards |',
					'| B | eslint | Promote warning rules |'
				].join('\n'),
				scope: 'See sub-items above.',
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'Add post-interaction assertions to e2e flows and remove isVisible guards' },
					{ index: 1, checked: false, text: 'Promote 24 warning-level eslint rules hidden by lint --quiet' },
					{ index: 2, checked: false, text: 'Fail Nuxt build on prerender errors to prevent 404 routes' },
					{ index: 3, checked: false, text: 'Clean up local links in archived markdown files and remove bundle-report.html' }
				]
			})

			const error = enforceOneTaskOneConcernGate(task)
			expect(error).toContain('One-task-one-concern gate blocked')
		})

		it('blocks a generic-titled task bundling a multi-item disjoint scope list and disjoint criteria', () => {
			const task = makeTask({
				title: 'Evaluation cleanup fixes',
				problem: 'Several unrelated issues discovered during review.',
				scope: 'E2E assertions, ESLint config rules, Nuxt prerender errors, and archived file links',
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'Add post-interaction assertions to e2e flows and remove isVisible guards' },
					{ index: 1, checked: false, text: 'Promote warning-level eslint rules hidden by lint --quiet' },
					{ index: 2, checked: false, text: 'Fail Nuxt build on prerender errors to prevent production 404s' },
					{ index: 3, checked: false, text: 'Clean up local machine links in archived files and delete bundle-report.html' }
				]
			})

			const error = enforceOneTaskOneConcernGate(task)
			expect(error).toContain('One-task-one-concern gate blocked')
		})

		it('blocks a zero-file multi-clause task combining unrelated concerns', () => {
			const task = makeTask({
				title: 'Fix OAuth login loop and adjust modal dark mode CSS',
				problem: 'OAuth callback loops and dark mode modal border is too faint.',
				scope: 'Authentication and styling',
				acceptanceCriteria: [
					{ index: 0, checked: false, text: 'Fix OAuth callback redirect loop during login handshake' },
					{ index: 1, checked: false, text: 'Adjust modal dark mode border contrast using CSS custom properties' }
				]
			})

			const error = enforceOneTaskOneConcernGate(task)
			expect(error).toContain('One-task-one-concern gate blocked')
		})

		it('enforces cross-subsystem and multi-concern checks inside handleWorkflowTask create and update', () => {
			handleWorkflowInit({ cwd: root })

			const blockedCreate = handleWorkflowTask({
				cwd: root,
				action: 'create',
				title: 'Bundle auth, billing, and notifications',
				problem: 'Three separate modules.',
				scope: [
					'`packages/auth/src/login.ts`',
					'`packages/billing/src/charge.ts`',
					'`packages/notify/src/push.ts`'
				],
				acceptanceCriteria: [
					'Fix login throttling in `packages/auth/src/login.ts`',
					'Fix currency rounding in `packages/billing/src/charge.ts`',
					'Add push retry in `packages/notify/src/push.ts`'
				]
			})
			expect(blockedCreate.isError).toBe(true)
			expect(blockedCreate.content[0].text).toContain('One-task-one-concern gate blocked')

			const focusedCreate = handleWorkflowTask({
				cwd: root,
				action: 'create',
				title: 'Fix login throttling',
				component: '`@acme/auth`',
				problem: 'Login endpoint allows brute-force bursts.',
				scope: '`packages/auth/src/login.ts`',
				acceptanceCriteria: ['Enforce rate limit in `packages/auth/src/login.ts`']
			})
			expect(focusedCreate.isError).toBeFalsy()

			const blockedUpdate = handleWorkflowTask({
				cwd: root,
				action: 'update',
				id: 'TASK-001',
				component: '`@acme/auth`, `@acme/billing`',
				scope: ['`packages/auth/src/login.ts`', '`packages/billing/src/charge.ts`'],
				addCriteria: ['Fix currency rounding in `packages/billing/src/charge.ts`']
			})
			expect(blockedUpdate.isError).toBe(true)
			expect(blockedUpdate.content[0].text).toContain('One-task-one-concern gate blocked')
		})
	})
})
