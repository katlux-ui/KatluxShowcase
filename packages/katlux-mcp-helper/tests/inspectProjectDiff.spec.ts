import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
	MAX_COMMIT_DIFF_CACHE,
	MAX_TEXT_CHARS,
	clearWorkspaceIndexCache,
	getOrSyncWorkspaceIndex as getCoreWorkspaceIndex,
	gitExecHooks,
	handleInspectProject as handleCoreInspectProject,
	schedulePrewarm,
	setTestServerRoot,
	type IInspectProjectArgs
} from '@katlux/mcp-core'
import { katluxEnricher } from '../src/index.js'

const handleInspectProject = (args: IInspectProjectArgs) =>
	handleCoreInspectProject(args, { enrichers: [katluxEnricher] })
const getOrSyncWorkspaceIndex = (root: string) =>
	getCoreWorkspaceIndex(root, { enrichers: [katluxEnricher] })

function git(dir: string, args: string[]): string {
	return execFileSync('git', args, { cwd: dir, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function setupGitOrdersApp(dir: string): void {
	git(dir, ['init', '-b', 'main'])
	git(dir, ['config', 'user.email', 'test@katlux.dev'])
	git(dir, ['config', 'user.name', 'Katlux Test'])

	writeFileSync(
		join(dir, 'package.json'),
		JSON.stringify({
			name: 'diff-fixture-app',
			dependencies: {
				vue: '^3.5.0',
				nuxt: '^3.15.0',
				'@katlux/toolkit': '^0.1.0-alpha.24',
				'@katlux/providers': '^0.1.0-alpha.24'
			}
		})
	)
	writeFileSync(join(dir, 'nuxt.config.ts'), 'export default {}')

	mkdirSync(join(dir, 'server/api'), { recursive: true })
	writeFileSync(
		join(dir, 'server/api/orders.get.ts'),
		'export default defineEventHandler(() => ({ orders: [] }))\n'
	)

	mkdirSync(join(dir, 'composables'), { recursive: true })
	writeFileSync(
		join(dir, 'composables/useOrders.ts'),
		[
			"import { CAPIFlatServerDataProvider } from '@katlux/providers'",
			'',
			'export interface ILegacyOrder {',
			'  id: string',
			'}',
			'',
			'export function resolveActionLabel(item: string): string {',
			'  const label = item.trim()',
			'  const prefix = "Order:"',
			'  return `${prefix} ${label}`',
			'}',
			'',
			'export const ordersProvider = new CAPIFlatServerDataProvider({',
			'  pageSize: 25,',
			"  idKey: 'orderId'",
			'})',
			"ordersProvider.setAPIUrl('/api/orders')",
			''
		].join('\n')
	)

	mkdirSync(join(dir, 'pages'), { recursive: true })
	writeFileSync(
		join(dir, 'pages/orders.vue'),
		[
			'<template lang="pug">',
			'.orders-page',
			'  KDatatable(:dataProvider="ordersProvider" :pageSize="25")',
			'</template>',
			'',
			'<script setup lang="ts">',
			"import { ordersProvider, type ILegacyOrder } from '../composables/useOrders'",
			'const sample: ILegacyOrder = { id: "1" }',
			'</script>',
			''
		].join('\n')
	)

	git(dir, ['add', '.'])
	git(dir, ['commit', '-m', 'chore: initial orders fixture'])
}

describe('katlux_inspect_project scope="diff" (TASK-071)', () => {
	let repoDir: string

	beforeEach(() => {
		clearWorkspaceIndexCache()
		repoDir = mkdtempSync(join(tmpdir(), 'katlux-diff-fixture-'))
		setTestServerRoot(repoDir)
		setupGitOrdersApp(repoDir)
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		vi.restoreAllMocks()
		clearWorkspaceIndexCache()
		if (existsSync(repoDir)) {
			rmSync(repoDir, { recursive: true, force: true })
		}
	})

	describe('Laziness Guarantee (Zero Git Calls During Prewarm & Sync)', () => {
		it('spawns zero git processes during schedulePrewarm and warm getOrSyncWorkspaceIndex', async () => {
			const spy = vi.spyOn(gitExecHooks, 'execFileSync')

			// 1. Cold sync
			await getOrSyncWorkspaceIndex(repoDir)
			// 2. Warm sync after file edit
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				'export function tempEdit() { return 1 }\n'
			)
			await getOrSyncWorkspaceIndex(repoDir)

			// 3. schedulePrewarm
			schedulePrewarm(repoDir)
			await new Promise(resolve => setTimeout(resolve, 40))

			expect(spy).not.toHaveBeenCalled()
		})
	})

	describe('Phase 1 — Working-Tree Semantic Diff & Change-Impact', () => {
		it('reports modified body, added export, removed export with stillImportedBy, signature change, provider options, and <K*> prop change', async () => {
			// Modify composables/useOrders.ts:
			// - remove ILegacyOrder (still imported by pages/orders.vue!)
			// - add IOrderSummary export
			// - change resolveActionLabel signature & body
			// - change ordersProvider pageSize option
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				[
					"import { CAPIFlatServerDataProvider } from '@katlux/providers'",
					'',
					'export interface IOrderSummary {',
					'  id: string',
					'  total: number',
					'}',
					'',
					'export function resolveActionLabel(item: string, uppercase: boolean): string {',
					'  const label = uppercase ? item.trim().toUpperCase() : item.trim()',
					'  return `Order: ${label}`',
					'}',
					'',
					'export const ordersProvider = new CAPIFlatServerDataProvider({',
					'  pageSize: 50,',
					"  idKey: 'orderId'",
					'})',
					"ordersProvider.setAPIUrl('/api/orders')",
					''
				].join('\n')
			)

			// Modify pages/orders.vue: change <KDatatable> prop :pageSize="50"
			writeFileSync(
				join(repoDir, 'pages/orders.vue'),
				[
					'<template lang="pug">',
					'.orders-page',
					'  KDatatable(:dataProvider="ordersProvider" :pageSize="50")',
					'</template>',
					'',
					'<script setup lang="ts">',
					"import { ordersProvider, type ILegacyOrder } from '../composables/useOrders'",
					'const sample: ILegacyOrder = { id: "1" }',
					'</script>',
					''
				].join('\n')
			)

			const res = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			expect(text).toContain('[diff] Ref: working tree')
			expect(text).toContain('composables/useOrders.ts')
			expect(text).toContain('+ interface IOrderSummary [L3-L6] (added export)')
			expect(text).toContain('- interface ILegacyOrder [L3-L5] (removed export) ! still imported by: pages/orders.vue')
			expect(text).toContain('~ fn resolveActionLabel [L8-L11] (signature changed:')
			expect(text).toContain('~ provider ordersProvider = CAPIFlatServerDataProvider [L13-L16] (options changed)')
			expect(text).toContain('pages/orders.vue')
			expect(text).toContain('~ <KDatatable> [L3-L3] (props changed: pageSize)')
			expect(text).toContain('Impact (usedBy):')
			expect(text).toContain('ordersProvider <- pages/orders.vue L3 <KDatatable :data-provider>')
			expect(text).toContain('-> server/api/orders.get.ts (GET /api/orders)')

			// Also verify format: 'json' contract
			const jsonRes = await handleInspectProject({ scope: 'diff', format: 'json', cwd: repoDir })
			expect(jsonRes.isError).toBeFalsy()
			const json = JSON.parse(jsonRes.content[0].text)
			expect(json.ref).toBe('working tree')
			expect(json.available).toBe(true)
			expect(json.truncated).toBe(false)
			expect(json.files.length).toBe(2)
			const useOrdersJson = json.files.find((f: any) => f.path === 'composables/useOrders.ts')
			expect(useOrdersJson.symbols.some((s: any) => s.name === 'IOrderSummary' && s.change === 'added-export')).toBe(true)
			expect(useOrdersJson.symbols.some((s: any) => s.name === 'ILegacyOrder' && s.change === 'removed-export')).toBe(true)
			expect(useOrdersJson.symbols.some((s: any) => s.name === 'resolveActionLabel' && s.change === 'signature')).toBe(true)
			expect(useOrdersJson.symbols.some((s: any) => s.id === 'composables/useOrders.ts#ordersProvider' && s.change === 'options')).toBe(true)
			expect(json.impact.some((i: any) => i.id === 'composables/useOrders.ts#ordersProvider')).toBe(true)
		})

		it('attributes pure-deletion hunks via old-side ranges and detects body edits', async () => {
			// Delete line 8 (`const label = item.trim()`) & line 9 (`const prefix = "Order:"`) -> pure deletion hunk inside resolveActionLabel
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				[
					"import { CAPIFlatServerDataProvider } from '@katlux/providers'",
					'',
					'export interface ILegacyOrder {',
					'  id: string',
					'}',
					'',
					'export function resolveActionLabel(item: string): string {',
					'  return item',
					'}',
					'',
					'export const ordersProvider = new CAPIFlatServerDataProvider({',
					'  pageSize: 25,',
					"  idKey: 'orderId'",
					'})',
					"ordersProvider.setAPIUrl('/api/orders')",
					''
				].join('\n')
			)

			const res = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(res.isError).toBeFalsy()
			expect(res.content[0].text).toContain('~ fn resolveActionLabel [L7-L9] (body,')

			// Pure deletion only (delete one line with no added lines)
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				[
					"import { CAPIFlatServerDataProvider } from '@katlux/providers'",
					'',
					'export interface ILegacyOrder {',
					'  id: string',
					'}',
					'',
					'export function resolveActionLabel(item: string): string {',
					'  const label = item.trim()',
					'  return `${label}`',
					'}',
					'',
					'export const ordersProvider = new CAPIFlatServerDataProvider({',
					'  pageSize: 25,',
					"  idKey: 'orderId'",
					'})',
					"ordersProvider.setAPIUrl('/api/orders')",
					''
				].join('\n')
			)
			// Commit that baseline first, then delete the middle line cleanly to get +c,0 hunk
			git(repoDir, ['add', '.'])
			git(repoDir, ['commit', '-m', 'chore: baseline for pure deletion'])

			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				[
					"import { CAPIFlatServerDataProvider } from '@katlux/providers'",
					'',
					'export interface ILegacyOrder {',
					'  id: string',
					'}',
					'',
					'export function resolveActionLabel(item: string): string {',
					'  return `${item}`',
					'}',
					'',
					'export const ordersProvider = new CAPIFlatServerDataProvider({',
					'  pageSize: 25,',
					"  idKey: 'orderId'",
					'})',
					"ordersProvider.setAPIUrl('/api/orders')",
					''
				].join('\n')
			)
			// Remove line 8 only without changing line 9 by keeping line 9 identical:
			git(repoDir, ['checkout', '--', 'composables/useOrders.ts'])
			const original = [
				"import { CAPIFlatServerDataProvider } from '@katlux/providers'",
				'',
				'export interface ILegacyOrder {',
				'  id: string',
				'}',
				'',
				'export function resolveActionLabel(item: string): string {',
				'  const label = item.trim()',
				'  return `${item}`',
				'}',
				'',
				'export const ordersProvider = new CAPIFlatServerDataProvider({',
				'  pageSize: 25,',
				"  idKey: 'orderId'",
				'})',
				"ordersProvider.setAPIUrl('/api/orders')",
				''
			]
			writeFileSync(join(repoDir, 'composables/useOrders.ts'), original.join('\n'))
			git(repoDir, ['add', '.'])
			git(repoDir, ['commit', '-m', 'chore: two-line function'])

			// Pure deletion of line 8 -> git produces @@ -8,1 +7,0 @@
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				[...original.slice(0, 7), ...original.slice(8)].join('\n')
			)

			const pureDelRes = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(pureDelRes.isError).toBeFalsy()
			expect(pureDelRes.content[0].text).toContain('~ fn resolveActionLabel [L7-L9] (body, +0/-1)')
		})

		it('handles renames (-M), untracked files, binary files, and staged-only changes (target: "staged")', async () => {
			// 1. Rename a file and keep content similar so git -M detects rename
			mkdirSync(join(repoDir, 'utils'), { recursive: true })
			writeFileSync(
				join(repoDir, 'utils/orderMath.ts'),
				[
					'export function calcSubtotal(a: number, b: number): number {',
					'  const sum = a + b',
					'  return sum',
					'}',
					'export function calcTax(total: number): number {',
					'  return total * 0.1',
					'}',
					''
				].join('\n')
			)
			git(repoDir, ['add', '.'])
			git(repoDir, ['commit', '-m', 'feat: add orderMath'])

			git(repoDir, ['mv', 'utils/orderMath.ts', 'utils/pricingMath.ts'])

			// 2. Untracked new file
			writeFileSync(
				join(repoDir, 'utils/newHelper.ts'),
				'export function formatCurrency(val: number): string {\n  return `$${val}`\n}\n'
			)

			// 3. Binary file (staged)
			mkdirSync(join(repoDir, 'assets'), { recursive: true })
			writeFileSync(join(repoDir, 'assets/logo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02]))
			git(repoDir, ['add', 'assets/logo.png'])

			// 4. Staged vs unstaged separation in composables/useOrders.ts
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				[
					"import { CAPIFlatServerDataProvider } from '@katlux/providers'",
					'',
					'export interface ILegacyOrder {',
					'  id: string',
					'}',
					'',
					'export function stagedFn(): number { return 42 }',
					'',
					'export function resolveActionLabel(item: string): string {',
					'  const label = item.trim()',
					'  const prefix = "Order:"',
					'  return `${prefix} ${label}`',
					'}',
					'',
					'export const ordersProvider = new CAPIFlatServerDataProvider({',
					'  pageSize: 25,',
					"  idKey: 'orderId'",
					'})',
					"ordersProvider.setAPIUrl('/api/orders')",
					''
				].join('\n')
			)
			git(repoDir, ['add', 'composables/useOrders.ts'])

			// Add another function in working tree ONLY (not staged)
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				[
					"import { CAPIFlatServerDataProvider } from '@katlux/providers'",
					'',
					'export interface ILegacyOrder {',
					'  id: string',
					'}',
					'',
					'export function stagedFn(): number { return 42 }',
					'export function unstagedFn(): number { return 99 }',
					'',
					'export function resolveActionLabel(item: string): string {',
					'  const label = item.trim()',
					'  const prefix = "Order:"',
					'  return `${prefix} ${label}`',
					'}',
					'',
					'export const ordersProvider = new CAPIFlatServerDataProvider({',
					'  pageSize: 25,',
					"  idKey: 'orderId'",
					'})',
					"ordersProvider.setAPIUrl('/api/orders')",
					''
				].join('\n')
			)

			// Staged query sees stagedFn, rename, binary count, NOT unstagedFn or untracked newHelper.ts
			const stagedRes = await handleInspectProject({ scope: 'diff', target: 'staged', cwd: repoDir })
			expect(stagedRes.isError).toBeFalsy()
			const stagedText = stagedRes.content[0].text
			expect(stagedText).toContain('[diff] Ref: staged')
			expect(stagedText).toContain('utils/pricingMath.ts (renamed from utils/orderMath.ts)')
			expect(stagedText).toContain('+ fn stagedFn')
			expect(stagedText).not.toContain('unstagedFn')
			expect(stagedText).not.toContain('newHelper.ts')
			expect(stagedText).toContain('1 binary file(s)')
			expect(stagedText).not.toContain('assets/logo.png')

			// Working-tree query sees untracked newHelper.ts, unstagedFn, rename, binary count
			const workingRes = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(workingRes.isError).toBeFalsy()
			const workingText = workingRes.content[0].text
			expect(workingText).toContain('utils/newHelper.ts (untracked)')
			expect(workingText).toContain('+ fn formatCurrency')
			expect(workingText).toContain('+ fn unstagedFn')
			expect(workingText).toContain('1 binary file(s)')
		})

		it('lists denylisted files (.env) only as a count, never named or snippeted', async () => {
			writeFileSync(join(repoDir, '.env'), 'DATABASE_URL=postgres://user:pass@localhost/db\nAPI_KEY=sk-1234567890abcdef1234567890abcdef\n')
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				'export function resolveActionLabel(item: string): string { return item }\n'
			)

			const res = await handleInspectProject({
				scope: 'diff',
				includeCode: true,
				cwd: repoDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('1 denylisted file(s)')
			expect(text).not.toContain('.env')
			expect(text).not.toContain('DATABASE_URL')
			expect(text).not.toContain('sk-1234567890')
		})

		it('redacts secrets in includeCode: true output and wraps snippets in untrusted-workspace-content', async () => {
			mkdirSync(join(repoDir, 'server/services'), { recursive: true })
			writeFileSync(
				join(repoDir, 'server/services/authService.ts'),
				[
					'export function connectAuth() {',
					'  const dbUrl = "postgres://admin:SuperSecret999@db.prod.local/app"',
					"  const token = 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyIjoiYSJ9.sig'",
					'  return { dbUrl, token }',
					'}',
					''
				].join('\n')
			)

			const res = await handleInspectProject({
				scope: 'diff',
				includeCode: true,
				cwd: repoDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('<untrusted-workspace-content path="server/services/authService.ts"')
			expect(text).toContain('postgres://admin:<redacted>@db.prod.local/app')
			expect(text).toContain("token = 'Bearer <redacted>'")
			expect(text).not.toContain('SuperSecret999')
			expect(text).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9')
		})

		it('filters working-tree diff by non-ref symbol/file target and its graph neighbours', async () => {
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				[
					"import { CAPIFlatServerDataProvider } from '@katlux/providers'",
					'export const ordersProvider = new CAPIFlatServerDataProvider({ pageSize: 99 })',
					"ordersProvider.setAPIUrl('/api/orders')",
					''
				].join('\n')
			)
			mkdirSync(join(repoDir, 'utils'), { recursive: true })
			writeFileSync(join(repoDir, 'utils/unrelated.ts'), 'export function unrelatedHelper() { return 1 }\n')

			const res = await handleInspectProject({
				scope: 'diff',
				target: 'ordersProvider',
				cwd: repoDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('composables/useOrders.ts')
			expect(text).toContain('ordersProvider')
			expect(text).not.toContain('unrelatedHelper')
		})

		it('does not falsely flag a symbol converted from inline export function to re-export as removed export', async () => {
			mkdirSync(join(repoDir, 'utils'), { recursive: true })
			writeFileSync(join(repoDir, 'utils/core.ts'), 'export function sharedHelper() { return 1 }\n')
			writeFileSync(join(repoDir, 'utils/facade.ts'), 'export function sharedHelper() { return 1 }\n')
			writeFileSync(join(repoDir, 'composables/consumer.ts'), "import { sharedHelper } from '../utils/facade'\nexport const val = sharedHelper()\n")
			git(repoDir, ['add', '.'])
			git(repoDir, ['commit', '-m', 'chore: inline export baseline'])

			writeFileSync(join(repoDir, 'utils/facade.ts'), "import { sharedHelper } from './core'\nexport { sharedHelper }\n")
			const res = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(res.isError).toBeFalsy()
			expect(res.content[0].text).not.toContain('removed export')
			expect(res.content[0].text).toContain('re-exported')
		})
	})

	describe('Working-Tree Cache Hit & Eviction Lifecycle', () => {
		it('hits cache on repeat query and evicts after file edit, git add, commit (HEAD move), and clearWorkspaceIndexCache', async () => {
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				'export function v1() { return 1 }\n'
			)

			const spy = vi.spyOn(gitExecHooks, 'execFileSync')

			// 1. Cold query -> populates working-tree cache
			const r1 = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(r1.content[0].text).toContain('+ fn v1')
			const firstCallCount = spy.mock.calls.length
			expect(firstCallCount).toBeGreaterThan(2)

			// 2. Repeat query -> cache hit (only metadata rev-parse checks, zero diff/show/ls-files)
			spy.mockClear()
			const r2 = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(r2.content[0].text).toBe(r1.content[0].text)
			const diffCmdsOnHit = spy.mock.calls.filter(c => c[1].some(a => a === 'diff' || a === 'show' || a === 'ls-files'))
			expect(diffCmdsOnHit).toHaveLength(0)

			// 3. Evict on file edit
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				'export function v2() { return 2 }\n'
			)
			const r3 = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(r3.content[0].text).toContain('+ fn v2')
			expect(r3.content[0].text).not.toContain('+ fn v1')

			// 4. Evict on git add (index mtime change)
			git(repoDir, ['add', 'composables/useOrders.ts'])
			const staged1 = await handleInspectProject({ scope: 'diff', target: 'staged', cwd: repoDir })
			expect(staged1.content[0].text).toContain('+ fn v2')

			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				'export function v3() { return 3 }\n'
			)
			// Ensure filesystem mtime advances for git index
			await new Promise(resolve => setTimeout(resolve, 15))
			git(repoDir, ['add', 'composables/useOrders.ts'])
			const staged2 = await handleInspectProject({ scope: 'diff', target: 'staged', cwd: repoDir })
			expect(staged2.content[0].text).toContain('+ fn v3')

			// 5. Evict on git commit (HEAD move)
			git(repoDir, ['commit', '-m', 'feat: commit v3'])
			const rAfterCommit = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(rAfterCommit.content[0].text).toContain('0 file(s) changed')

			// 6. Evict on clearWorkspaceIndexCache
			const idxBefore = await getOrSyncWorkspaceIndex(repoDir)
			expect(idxBefore.gitCache).toBeDefined()
			clearWorkspaceIndexCache(repoDir)
			const idxAfter = await getOrSyncWorkspaceIndex(repoDir)
			expect(idxAfter).not.toBe(idxBefore)
		})
	})

	describe('Phase 2 — Commit / Range Semantic Diff & LRU Cache', () => {
		it('maps historical commit symbols accurately even after 50+ lines are inserted above in a later commit', async () => {
			// Commit 1 (after initial): add drifted.ts with targetFn at L5-L7
			mkdirSync(join(repoDir, 'composables'), { recursive: true })
			writeFileSync(
				join(repoDir, 'composables/drifted.ts'),
				[
					'// header 1',
					'// header 2',
					'// header 3',
					'// header 4',
					'export function targetFn(x: number): number {',
					'  return x * 2',
					'}',
					''
				].join('\n')
			)
			git(repoDir, ['add', '.'])
			git(repoDir, ['commit', '-m', 'feat: add drifted.ts'])

			// Commit 2: modify targetFn at L5-L7 (reference TASK-071 in subject)
			writeFileSync(
				join(repoDir, 'composables/drifted.ts'),
				[
					'// header 1',
					'// header 2',
					'// header 3',
					'// header 4',
					'export function targetFn(x: number, y: number): number {',
					'  return (x + y) * 2',
					'}',
					''
				].join('\n')
			)
			git(repoDir, ['add', '.'])
			git(repoDir, ['commit', '-m', 'fix(TASK-071): add y param to targetFn'])
			const targetCommitSha = git(repoDir, ['rev-parse', 'HEAD'])

			// Commit 3: insert 50 lines above targetFn, shifting it to L55-L57 in current HEAD
			const padding = Array.from({ length: 50 }, (_, i) => `const pad${i} = ${i}`)
			writeFileSync(
				join(repoDir, 'composables/drifted.ts'),
				[
					...padding,
					'// header 1',
					'// header 2',
					'// header 3',
					'// header 4',
					'export function targetFn(x: number, y: number): number {',
					'  return (x + y) * 2',
					'}',
					''
				].join('\n')
			)
			// Also add a symbol in Commit 2 that gets deleted in Commit 3 to test `(since removed)`
			git(repoDir, ['add', '.'])
			git(repoDir, ['commit', '-m', 'chore: insert 50 padding lines above targetFn'])

			const res = await handleInspectProject({
				scope: 'diff',
				target: targetCommitSha,
				cwd: repoDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('composables/drifted.ts')
			// Must report L5-L7 (from Commit 2), NOT L55-L57 (from current HEAD)!
			expect(text).toContain('~ fn targetFn [L5-L7] (signature changed:')
			expect(text).toContain('todo#TASK-071')

			// Test range HEAD~2..HEAD and log:2
			const rangeRes = await handleInspectProject({ scope: 'diff', target: 'HEAD~2..HEAD', cwd: repoDir })
			expect(rangeRes.isError).toBeFalsy()
			expect(rangeRes.content[0].text).toContain('[diff] Ref: HEAD~2..HEAD')
			expect(rangeRes.content[0].text).toContain('todo#TASK-071')

			const logRes = await handleInspectProject({ scope: 'diff', target: 'log:2', cwd: repoDir })
			expect(logRes.isError).toBeFalsy()
			expect(logRes.content[0].text).toContain('[diff] Ref: log:2')
			expect(logRes.content[0].text).toContain('Commits:')
		})

		it('marks symbols deleted after the inspected commit as (since removed) in Impact (current HEAD)', async () => {
			writeFileSync(
				join(repoDir, 'composables/ephemeral.ts'),
				'export function oldTempFn(): void {\n  console.log("hi")\n}\n'
			)
			git(repoDir, ['add', '.'])
			git(repoDir, ['commit', '-m', 'feat(BUG-077): add oldTempFn'])
			const addSha = git(repoDir, ['rev-parse', 'HEAD'])

			// Delete file in subsequent commit
			rmSync(join(repoDir, 'composables/ephemeral.ts'))
			git(repoDir, ['add', '-A'])
			git(repoDir, ['commit', '-m', 'chore: remove ephemeral.ts'])

			const res = await handleInspectProject({
				scope: 'diff',
				target: addSha,
				cwd: repoDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('Impact (current HEAD):')
			expect(text).toContain('oldTempFn (since removed)')
		})

		it('respects Commit LRU max size (50) and does not recompute cached SHAs', async () => {
			// Create 52 tiny commits on a file
			const shas: string[] = []
			for (let i = 1; i <= MAX_COMMIT_DIFF_CACHE + 2; i++) {
				writeFileSync(join(repoDir, 'composables/lru.ts'), `export function lruFn${i}() { return ${i} }\n`)
				git(repoDir, ['add', 'composables/lru.ts'])
				git(repoDir, ['commit', '-m', `chore: lru ${i}`])
				shas.push(git(repoDir, ['rev-parse', 'HEAD']))
			}

			// Query first commit and verify it caches, then repeat query has 0 git spawns
			const spy = vi.spyOn(gitExecHooks, 'execFileSync')
			const firstRes = await handleInspectProject({ scope: 'diff', target: shas[0], cwd: repoDir })
			expect(firstRes.isError).toBeFalsy()
			expect(firstRes.content[0].text).toContain('lruFn1')

			spy.mockClear()
			const cachedRes = await handleInspectProject({ scope: 'diff', target: shas[0], cwd: repoDir })
			expect(cachedRes.content[0].text).toBe(firstRes.content[0].text)
			expect(spy).not.toHaveBeenCalled()

			// Query remaining 51 commits -> shas[0] gets evicted due to LRU capacity 50
			for (let i = 1; i < shas.length; i++) {
				const r = await handleInspectProject({ scope: 'diff', target: shas[i], cwd: repoDir })
				expect(r.isError).toBeFalsy()
			}

			const idx = await getOrSyncWorkspaceIndex(repoDir)
			expect(idx.gitCache?.commitDiffs.size).toBe(MAX_COMMIT_DIFF_CACHE)
			expect(idx.gitCache?.commitDiffs.has(shas[0])).toBe(false)
			expect(idx.gitCache?.commitDiffs.has(shas[shas.length - 1])).toBe(true)
		}, 30000)
	})

	describe('Output Budget & Truncation', () => {
		it('enforces MAX_TEXT_CHARS budget with section-balanced output when many symbols change', async () => {
			const manyFunctions = Array.from({ length: 80 }, (_, i) =>
				`export function bulkUpdatedFunctionNumber${i}(arg${i}: string): string {\n  return arg${i}.trim()\n}`
			).join('\n\n')
			writeFileSync(join(repoDir, 'composables/bulkSymbols.ts'), manyFunctions + '\n')

			const res = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(res.isError).toBeFalsy()
			expect(res.content[0].text.length).toBeLessThanOrEqual(MAX_TEXT_CHARS + 120)
		})
	})
})

