import { EventEmitter } from 'node:events'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, unlinkSync, renameSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	getOrSyncWorkspaceIndex,
	clearWorkspaceIndexCache,
	disposeWorkspaceWatchers,
	introspectionCacheHooks,
	buildProjectGraph,
	patchProjectGraph,
	MAX_DIRTY_PATHS,
	type IProjectGraph
} from '../src/introspection/index.js'
import { handleBatch } from '../src/tools/batch.js'
import { setTestServerRoot } from '../src/index.js'

function serializeGraph(graph: IProjectGraph): Record<string, unknown> {
	const out: Record<string, unknown> = {}
	for (const id of Array.from(graph.nodes.keys()).sort()) {
		const node = graph.nodes.get(id)!
		out[id] = {
			id: node.id,
			filePath: node.filePath,
			symbolName: node.symbolName,
			kind: node.kind,
			confidence: node.confidence,
			uses: Array.from(node.uses).sort(),
			usedBy: Array.from(node.usedBy).sort(),
			metadata: node.metadata
		}
	}
	return out
}

function seedMultiStackWorkspace(root: string): void {
	mkdirSync(join(root, 'pages'), { recursive: true })
	mkdirSync(join(root, 'components'), { recursive: true })
	mkdirSync(join(root, 'composables'), { recursive: true })
	mkdirSync(join(root, 'utils'), { recursive: true })
	mkdirSync(join(root, 'types'), { recursive: true })
	mkdirSync(join(root, 'server/api'), { recursive: true })
	mkdirSync(join(root, 'db/migrations'), { recursive: true })
	mkdirSync(join(root, 'tests/bdd/features'), { recursive: true })
	mkdirSync(join(root, 'tests/bdd/steps'), { recursive: true })

	writeFileSync(join(root, 'nuxt.config.ts'), 'export default {}')
	writeFileSync(
		join(root, 'package.json'),
		JSON.stringify({
			name: 'watcher-sync-fixture',
			devDependencies: {
				vitest: '^3.0.0',
				'playwright-bdd': '^8.0.0'
			}
		})
	)

	writeFileSync(
		join(root, 'types/order.ts'),
		'export interface IOrder {\n  id: string\n  total: number\n}\n'
	)
	writeFileSync(
		join(root, 'utils/formatPrice.ts'),
		'export function formatPrice(v: number): string {\n  return `$${v.toFixed(2)}`\n}\n'
	)
	writeFileSync(
		join(root, 'composables/useOrders.ts'),
		"import type { IOrder } from '../types/order'\nexport function useOrders(): IOrder[] {\n  return []\n}\n"
	)
	writeFileSync(
		join(root, 'components/OrderCard.vue'),
		'<script setup lang="ts">\nimport { inject } from "vue"\nimport { formatPrice } from "../utils/formatPrice"\nconst theme = inject("theme")\n</script>\n<template><div class="order-card">{{ formatPrice(10) }}</div></template>\n'
	)
	writeFileSync(
		join(root, 'pages/orders.vue'),
		'<script setup lang="ts">\nimport { provide } from "vue"\nprovide("theme", "dark")\nconst orders = useOrders()\n</script>\n<template><OrderCard /><PendingBanner /></template>\n'
	)
	writeFileSync(
		join(root, 'db/schema.sql'),
		'CREATE TABLE orders (\n  id TEXT PRIMARY KEY,\n  total INTEGER NOT NULL\n);\n'
	)
	writeFileSync(
		join(root, 'db/migrations/001_add_status.sql'),
		'ALTER TABLE orders ADD COLUMN status TEXT;\n'
	)
	writeFileSync(
		join(root, 'server/api/orders.get.ts'),
		'export default defineEventHandler(async () => {\n  return db.select().from(orders)\n})\n'
	)
	writeFileSync(
		join(root, 'tests/orders.spec.ts'),
		'import { describe, it, expect } from "vitest"\ndescribe("OrderCard", () => {\n  it("renders", () => {\n    expect(true).toBe(true)\n  })\n})\n'
	)
	writeFileSync(
		join(root, 'tests/bdd/features/orders.feature'),
		'Feature: Orders\n  Scenario: View orders\n    Given the user visits "/orders"\n    Then the order card is visible\n'
	)
	writeFileSync(
		join(root, 'tests/bdd/steps/orders.steps.ts'),
		'import { createBdd } from "playwright-bdd"\nconst { Given } = createBdd()\nGiven("the user visits {string}", async ({ page }, url: string) => {\n  await page.goto(url)\n})\n'
	)
}

describe('getOrSyncWorkspaceIndex', () => {
	let tempProject: string

	beforeEach(() => {
		tempProject = mkdtempSync(join(tmpdir(), 'katlux-watcher-sync-'))
		setTestServerRoot(tempProject)
		seedMultiStackWorkspace(tempProject)
	})

	afterEach(() => {
		vi.restoreAllMocks()
		clearWorkspaceIndexCache()
		disposeWorkspaceWatchers()
		if (existsSync(tempProject)) {
			rmSync(tempProject, { recursive: true, force: true })
		}
	})

	it('coalesces repeated calls inside katlux_batch with 0 workspace walks on clean reads', async () => {
		const walkSpy = vi.spyOn(introspectionCacheHooks, 'walkProjectWorkspace')

		const batchRes = await handleBatch({
			calls: [
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'overview' } },
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'stats' } },
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'components' } },
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'types' } },
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'sql' } },
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'slice', target: 'orders' } },
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'tests' } },
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'overview' } }
			]
		})

		const payload = JSON.parse(batchRes.content[0].text)
		expect(payload.total).toBe(8)
		expect(payload.failed).toBe(0)
		// Only the initial cold build walks the workspace; calls 2..8 coalesce in memory
		expect(walkSpy).toHaveBeenCalledTimes(1)

		walkSpy.mockClear()

		// Subsequent clean batch executes with 0 walks
		const cleanBatchRes = await handleBatch({
			calls: [
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'overview' } },
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'stats', format: 'json' } },
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'types' } },
				{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'sql' } }
			]
		})

		const cleanPayload = JSON.parse(cleanBatchRes.content[0].text)
		expect(cleanPayload.failed).toBe(0)
		expect(walkSpy).toHaveBeenCalledTimes(0)
	})

	it('invalidates batch snapshot when a mutating tool executes mid-batch', async () => {
		const walkSpy = vi.spyOn(introspectionCacheHooks, 'walkProjectWorkspace')

		const res = await handleBatch(
			{
				calls: [
					{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'stats', format: 'json' } },
					{ tool: 'katlux_scaffold', args: { cwd: tempProject, target: 'pages/extra.vue' } },
					{ tool: 'katlux_inspect_project', args: { cwd: tempProject, scope: 'stats', format: 'json' } }
				]
			},
			async (tool, args) => {
				if (tool === 'katlux_inspect_project') {
					const { handleInspectProject } = await import('../src/tools/inspectProject.js')
					return handleInspectProject(args)
				}
				// Simulate a write tool creating a file mid-batch
				writeFileSync(join(tempProject, 'pages/extra.vue'), '<template><div>Extra</div></template>')
				return { content: [{ type: 'text', text: 'created' }] }
			}
		)

		const parsed = JSON.parse(res.content[0].text)
		expect(parsed.failed).toBe(0)
		// Initial cold walk only; post-mutation inspect uses targeted watcher dirty check (0 full walks)
		expect(walkSpy).toHaveBeenCalledTimes(1)
		const afterStats = parsed.results[2].data
		expect(afterStats.filesAnalyzed.totalIndexed).toBeGreaterThan(parsed.results[0].data.filesAnalyzed.totalIndexed)
	})

	it('skips full workspace stat walks on clean watcher reads and ignores excluded directories', async () => {
		const walkSpy = vi.spyOn(introspectionCacheHooks, 'walkProjectWorkspace')

		const cold = await getOrSyncWorkspaceIndex(tempProject)
		expect(walkSpy).toHaveBeenCalledTimes(1)
		expect(cold.stats.lastSyncMode).toBe('cold')

		walkSpy.mockClear()

		// Clean read skips walk completely
		const clean1 = await getOrSyncWorkspaceIndex(tempProject)
		expect(walkSpy).toHaveBeenCalledTimes(0)
		expect(clean1.stats.lastSyncMode).toBe('watcher-clean')
		expect(clean1.stats.reparsed).toBe(0)
		expect(clean1.stats.deleted).toBe(0)
		expect(clean1.stats.cached).toBe(cold.files.size)

		// Activity inside excluded dirs (.git, node_modules, .nuxt) must not dirty the watcher
		mkdirSync(join(tempProject, '.git'), { recursive: true })
		writeFileSync(join(tempProject, '.git/index'), 'binary')
		mkdirSync(join(tempProject, 'node_modules/fake'), { recursive: true })
		writeFileSync(join(tempProject, 'node_modules/fake/index.ts'), 'export const x = 1')

		const clean2 = await getOrSyncWorkspaceIndex(tempProject)
		expect(walkSpy).toHaveBeenCalledTimes(0)
		expect(clean2.stats.lastSyncMode).toBe('watcher-clean')
	})

	it('propagates live file creation, edit, rename, and deletion with 0 full walks and matches cold ProjectGraph', async () => {
		const walkSpy = vi.spyOn(introspectionCacheHooks, 'walkProjectWorkspace')
		const cold = await getOrSyncWorkspaceIndex(tempProject)
		expect(cold.graph.getNode('component#PendingBanner')?.usedBy.has('pages/orders.vue')).toBe(true)
		walkSpy.mockClear()

		// 1. Live file creation resolving a previously dynamic component node
		writeFileSync(
			join(tempProject, 'components/PendingBanner.vue'),
			'<template><div class="banner">Notice</div></template>\n'
		)
		const afterCreate = await getOrSyncWorkspaceIndex(tempProject)
		expect(walkSpy).toHaveBeenCalledTimes(0)
		expect(afterCreate.stats.lastSyncMode).toBe('watcher-dirty')
		expect(afterCreate.stats.reparsed).toBe(1)
		expect(afterCreate.graph.getNode('component#PendingBanner')).toBeUndefined()
		expect(afterCreate.graph.getNode('pages/orders.vue')?.uses.has('components/PendingBanner.vue')).toBe(true)

		// Verify incremental graph matches a fresh cold build identically
		const coldAfterCreate = buildProjectGraph(new Map(afterCreate.files), [], tempProject)
		expect(serializeGraph(afterCreate.graph)).toEqual(serializeGraph(coldAfterCreate))

		// 2. Live file edit (add BDD Then step definition + modify composable)
		writeFileSync(
			join(tempProject, 'tests/bdd/steps/orders.steps.ts'),
			'import { createBdd } from "playwright-bdd"\nconst { Given, Then } = createBdd()\nGiven("the user visits {string}", async ({ page }, url: string) => {\n  await page.goto(url)\n})\nThen("the order card is visible", async ({ page }) => {\n  await page.getByText("order").isVisible()\n})\n'
		)
		const afterEdit = await getOrSyncWorkspaceIndex(tempProject)
		expect(walkSpy).toHaveBeenCalledTimes(0)
		expect(afterEdit.stats.lastSyncMode).toBe('watcher-dirty')
		expect(afterEdit.testSummary?.unmatchedBddSteps).toHaveLength(0)

		const coldAfterEdit = buildProjectGraph(new Map(afterEdit.files), [], tempProject)
		expect(serializeGraph(afterEdit.graph)).toEqual(serializeGraph(coldAfterEdit))

		// 3. Live file rename
		renameSync(join(tempProject, 'utils/formatPrice.ts'), join(tempProject, 'utils/formatCurrency.ts'))
		const afterRename = await getOrSyncWorkspaceIndex(tempProject)
		expect(walkSpy).toHaveBeenCalledTimes(0)
		expect(afterRename.stats.lastSyncMode).toBe('watcher-dirty')
		expect(afterRename.files.has('utils/formatPrice.ts')).toBe(false)
		expect(afterRename.files.has('utils/formatCurrency.ts')).toBe(true)
		expect(afterRename.graph.getNode('utils/formatPrice.ts')).toBeUndefined()
		expect(afterRename.graph.getNode('utils/formatCurrency.ts')).toBeDefined()

		const coldAfterRename = buildProjectGraph(new Map(afterRename.files), [], tempProject)
		expect(serializeGraph(afterRename.graph)).toEqual(serializeGraph(coldAfterRename))

		// 4. Live file deletion (migration + component)
		unlinkSync(join(tempProject, 'db/migrations/001_add_status.sql'))
		unlinkSync(join(tempProject, 'components/PendingBanner.vue'))
		const afterDelete = await getOrSyncWorkspaceIndex(tempProject)
		expect(walkSpy).toHaveBeenCalledTimes(0)
		expect(afterDelete.stats.deleted).toBe(2)
		expect(afterDelete.graph.getNode('db#orders')?.metadata?.alterations).toEqual([])
		expect(afterDelete.graph.getNode('component#PendingBanner')?.usedBy.has('pages/orders.vue')).toBe(true)

		const coldAfterDelete = buildProjectGraph(new Map(afterDelete.files), [], tempProject)
		expect(serializeGraph(afterDelete.graph)).toEqual(serializeGraph(coldAfterDelete))
	})

	it('falls back cleanly to mtime delta sync when OS watchers throw or emit errors, and disposes watchers on clear', async () => {
		const closeSpy = vi.fn()
		const fakeEmitter = new EventEmitter() as EventEmitter & { close: () => void; unref: () => void }
		fakeEmitter.close = closeSpy
		fakeEmitter.unref = vi.fn()

		// 1. Watcher throws synchronously -> immediate mtime-delta fallback
		const watchSpy = vi.spyOn(introspectionCacheHooks, 'watch').mockImplementation(() => {
			throw new Error('EMFILE: watch unavailable')
		})

		const cold = await getOrSyncWorkspaceIndex(tempProject)
		expect(cold.stats.lastSyncMode).toBe('cold')

		writeFileSync(join(tempProject, 'utils/formatPrice.ts'), 'export function formatPrice(v: number) { return String(v) }\n')
		const fallbackSync = await getOrSyncWorkspaceIndex(tempProject)
		expect(fallbackSync.stats.lastSyncMode).toBe('mtime-delta')
		expect(fallbackSync.stats.reparsed).toBe(1)

		// 2. Async watcher error -> disposes watcher without crashing & falls back to mtime-delta
		clearWorkspaceIndexCache(tempProject)
		watchSpy.mockImplementation(() => fakeEmitter as unknown as ReturnType<typeof introspectionCacheHooks.watch>)

		await getOrSyncWorkspaceIndex(tempProject)
		fakeEmitter.emit('error', new Error('ENOSPC'))
		expect(closeSpy).toHaveBeenCalledTimes(1)

		writeFileSync(join(tempProject, 'utils/formatPrice.ts'), 'export function formatPrice(v: number) { return `${v}` }\n')
		const afterErrSync = await getOrSyncWorkspaceIndex(tempProject)
		expect(afterErrSync.stats.lastSyncMode).toBe('mtime-delta')
		expect(afterErrSync.stats.reparsed).toBe(1)

		// 3. Explicit disposal closes active watchers
		closeSpy.mockClear()
		clearWorkspaceIndexCache(tempProject)
		await getOrSyncWorkspaceIndex(tempProject)
		disposeWorkspaceWatchers(tempProject)
		expect(closeSpy).toHaveBeenCalledTimes(1)
	})

	it('bounds dirty path tracking when excessive files change and falls back to delta walk', async () => {
		let capturedListener: ((event: string, filename: string | Buffer | null) => void) | undefined
		const fakeEmitter = new EventEmitter() as EventEmitter & { close: () => void; unref: () => void }
		fakeEmitter.close = vi.fn()
		fakeEmitter.unref = vi.fn()

		vi.spyOn(introspectionCacheHooks, 'watch').mockImplementation(((_root: unknown, _opts: unknown, listener?: unknown) => {
			capturedListener = (typeof _opts === 'function' ? _opts : listener) as typeof capturedListener
			return fakeEmitter as unknown as ReturnType<typeof introspectionCacheHooks.watch>
		}) as unknown as typeof introspectionCacheHooks.watch)
		const walkSpy = vi.spyOn(introspectionCacheHooks, 'walkProjectWorkspace')

		await getOrSyncWorkspaceIndex(tempProject)
		expect(walkSpy).toHaveBeenCalledTimes(1)
		expect(capturedListener).toBeDefined()

		// Simulate more than MAX_DIRTY_PATHS events
		for (let i = 0; i <= MAX_DIRTY_PATHS + 5; i++) {
			capturedListener!('change', `src/file-${i}.ts`)
		}

		const resynced = await getOrSyncWorkspaceIndex(tempProject)
		expect(walkSpy).toHaveBeenCalledTimes(2)
		expect(resynced.stats.lastSyncMode).toBe('mtime-delta')
	})

	it('patchProjectGraph matches buildProjectGraph for direct file, hub, and large-delta full-rebuild paths', async () => {
		const coldIndex = await getOrSyncWorkspaceIndex(tempProject, { watch: false })
		const workingFiles = new Map(coldIndex.files)
		const incGraph = buildProjectGraph(workingFiles, [], tempProject)

		// Delete a file and patch directly
		workingFiles.delete('utils/formatPrice.ts')
		const delPatch = patchProjectGraph(incGraph, workingFiles, { deletedFiles: ['utils/formatPrice.ts'] }, [], tempProject)
		expect(delPatch.mode).toBe('incremental')
		expect(delPatch.removedFiles).toEqual(['utils/formatPrice.ts'])
		const coldAfterDel = buildProjectGraph(workingFiles, [], tempProject)
		expect(serializeGraph(delPatch.graph)).toEqual(serializeGraph(coldAfterDel))

		// Rename via explicit renamedFiles delta
		const orderCard = workingFiles.get('components/OrderCard.vue')!
		workingFiles.delete('components/OrderCard.vue')
		workingFiles.set('components/InvoiceCard.vue', { ...orderCard, filePath: 'components/InvoiceCard.vue' })
		const renPatch = patchProjectGraph(
			delPatch.graph,
			workingFiles,
			{ renamedFiles: [{ from: 'components/OrderCard.vue', to: 'components/InvoiceCard.vue' }] },
			[],
			tempProject
		)
		expect(renPatch.mode).toBe('incremental')
		const coldAfterRen = buildProjectGraph(workingFiles, [], tempProject)
		expect(serializeGraph(renPatch.graph)).toEqual(serializeGraph(coldAfterRen))

		// Large delta (>50 files) falls back to full-rebuild
		const manyChanged: string[] = []
		for (let i = 0; i < 60; i++) {
			const p = `utils/gen-${i}.ts`
			manyChanged.push(p)
			workingFiles.set(p, {
				filePath: p,
				mtimeMs: 1,
				size: 10,
				imports: [],
				exports: [`fn${i}`],
				facts: { kind: 'other' }
			})
		}
		const bigPatch = patchProjectGraph(renPatch.graph, workingFiles, { changedFiles: manyChanged }, [], tempProject)
		expect(bigPatch.mode).toBe('full-rebuild')
		const coldAfterBig = buildProjectGraph(workingFiles, [], tempProject)
		expect(serializeGraph(bigPatch.graph)).toEqual(serializeGraph(coldAfterBig))
	})
})
