import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { handleInspectProject, clearWorkspaceIndexCache, setTestServerRoot } from '../src/index.js'
import {
	evaluatePackageGate,
	compareSemver,
	parsePackageGate,
	resolveInstalledPackageVersion,
	extractAnnotations
} from '../src/introspection/scanner.js'

describe('Inline @workaround / TODO indexing & package version trigger', () => {
	describe('compareSemver & evaluatePackageGate', () => {
		it('correctly compares semantic versions and prereleases', () => {
			expect(compareSemver('2.3.1', '2.3.0')).toBeGreaterThan(0)
			expect(compareSemver('2.2.4', '2.3.0')).toBeLessThan(0)
			expect(compareSemver('2.3.0', '2.3.0')).toBe(0)
			expect(compareSemver('v2.3.0', '2.3.0')).toBe(0)
			expect(compareSemver('^2.3.0', '2.3.0')).toBe(0)
			expect(compareSemver('2.3.0-alpha.1', '2.3.0')).toBeLessThan(0)
			expect(compareSemver('2.3.0', '2.3.0-alpha.1')).toBeGreaterThan(0)
		})

		it('evaluates forward target syntax (@workaround(pkg >= 2.3.0))', () => {
			const gate = parsePackageGate('pinia >= 2.3.0')!
			expect(gate).toBeDefined()
			expect(gate.packageName).toBe('pinia')
			expect(gate.operator).toBe('>=')
			expect(gate.targetVersion).toBe('2.3.0')

			expect(evaluatePackageGate(gate, '2.2.4')).toBe('blocked')
			expect(evaluatePackageGate(gate, '2.3.0')).toBe('ready')
			expect(evaluatePackageGate(gate, '2.3.1')).toBe('ready')
			expect(evaluatePackageGate(gate, undefined)).toBe('uninstalled')
		})

		it('evaluates affected version syntax (@workaround(pkg < 2.3.0))', () => {
			const gate = parsePackageGate('pinia < 2.3.0')!
			expect(gate).toBeDefined()
			expect(gate.packageName).toBe('pinia')
			expect(gate.operator).toBe('<')
			expect(gate.targetVersion).toBe('2.3.0')

			expect(evaluatePackageGate(gate, '2.2.4')).toBe('blocked')
			expect(evaluatePackageGate(gate, '2.3.0')).toBe('ready')
			expect(evaluatePackageGate(gate, '2.3.1')).toBe('ready')
			expect(evaluatePackageGate(gate, undefined)).toBe('uninstalled')
		})

		it('handles caret, tilde, and equality operators', () => {
			const caretGate = parsePackageGate('@katlux/core ^0.4.0')!
			expect(evaluatePackageGate(caretGate, '0.3.9')).toBe('blocked')
			expect(evaluatePackageGate(caretGate, '0.4.0')).toBe('ready')
			expect(evaluatePackageGate(caretGate, '0.4.2')).toBe('ready')

			const eqGate = parsePackageGate('lodash = 4.17.21')!
			expect(evaluatePackageGate(eqGate, '4.17.20')).toBe('blocked')
			expect(evaluatePackageGate(eqGate, '4.17.21')).toBe('ready')
		})
	})

	describe('resolveInstalledPackageVersion', () => {
		let testRoot: string

		beforeEach(() => {
			testRoot = mkdtempSync(join(tmpdir(), 'katlux-pkg-resolve-'))
			mkdirSync(join(testRoot, 'node_modules/pinia'), { recursive: true })
			writeFileSync(
				join(testRoot, 'node_modules/pinia/package.json'),
				JSON.stringify({ name: 'pinia', version: '2.3.1' })
			)
			writeFileSync(
				join(testRoot, 'package.json'),
				JSON.stringify({
					dependencies: {
						vue: '^3.5.0',
						'vue-router': '^4.2.0'
					}
				})
			)
		})

		afterEach(() => {
			if (existsSync(testRoot)) {
				rmSync(testRoot, { recursive: true, force: true })
			}
		})

		it('does not read node_modules/<pkg>/package.json and returns undefined when not in root package.json', () => {
			const cache = new Map<string, string>()
			const version = resolveInstalledPackageVersion(testRoot, 'pinia', cache)

			expect(version).toBeUndefined()
			expect(cache.get('pinia')).toBe('')
		})

		it('falls back to root package.json if node_modules package is not installed', () => {
			const cache = new Map<string, string>()
			const version = resolveInstalledPackageVersion(testRoot, 'vue-router', cache)
			expect(version).toBe('4.2.0')
		})

		it('returns undefined for uninstalled packages', () => {
			const cache = new Map<string, string>()
			const version = resolveInstalledPackageVersion(testRoot, 'non-existent-pkg', cache)
			expect(version).toBeUndefined()
		})
	})

	describe('extractAnnotations', () => {
		it('extracts annotations from code comments with line numbers and task IDs', () => {
			const code = [
				'// @workaround(pinia >= 2.3.0) [TASK-062]: Remove manual store hydration cast',
				'const x = 1',
				'// TODO(vue-router >= 4.5.0): Switch to native typed route params',
				'const y = 2',
				'// TODO [TASK-061]: Replace custom filter with KDatePicker range mode',
				'/* FIXME: Handle empty dataset edge case */',
				'<!-- HACK: Quick workaround for Safari flex wrap -->'
			].join('\n')

			const cache = new Map<string, string>([
				['pinia', '2.3.1'],
				['vue-router', '4.2.0']
			])

			const annotations = extractAnnotations(code, 'vue-component', 'pages/orders.vue', '/dummy', cache)
			expect(annotations).toHaveLength(5)

			expect(annotations[0]).toMatchObject({
				kind: 'workaround',
				line: 1,
				taskId: 'TASK-062',
				message: 'Remove manual store hydration cast',
				packageGate: {
					packageName: 'pinia',
					operator: '>=',
					targetVersion: '2.3.0',
					installedVersion: '2.3.1',
					status: 'ready'
				}
			})

			expect(annotations[1]).toMatchObject({
				kind: 'todo',
				line: 3,
				message: 'Switch to native typed route params',
				packageGate: {
					packageName: 'vue-router',
					operator: '>=',
					targetVersion: '4.5.0',
					installedVersion: '4.2.0',
					status: 'blocked'
				}
			})

			expect(annotations[2]).toMatchObject({
				kind: 'todo',
				line: 5,
				taskId: 'TASK-061',
				message: 'Replace custom filter with KDatePicker range mode'
			})

			expect(annotations[3]).toMatchObject({
				kind: 'fixme',
				line: 6,
				message: 'Handle empty dataset edge case'
			})

			expect(annotations[4]).toMatchObject({
				kind: 'hack',
				line: 7,
				message: 'Quick workaround for Safari flex wrap'
			})
		})

		it('extracts - **Wait For Package**: metadata from markdown task files', () => {
			const taskMd = [
				'# [TASK-077] Upgrade to Pinia Store Native Hydration',
				'- **Status**: `[ ] TODO`',
				'- **Wait For Package**: `pinia >= 2.3.0`',
				'',
				'Details of the refactor...'
			].join('\n')

			const cache = new Map<string, string>([['pinia', '2.3.1']])
			const annotations = extractAnnotations(
				taskMd,
				'todo',
				'todo/tasks/TASK-077-pinia-upgrade.md',
				'/dummy',
				cache
			)

			expect(annotations).toHaveLength(1)
			expect(annotations[0]).toMatchObject({
				kind: 'workaround',
				line: 3,
				taskId: 'TASK-077',
				packageGate: {
					packageName: 'pinia',
					operator: '>=',
					targetVersion: '2.3.0',
					installedVersion: '2.3.1',
					status: 'ready'
				}
			})
		})

		it('redacts sensitive secrets in annotation messages (0 leaks)', () => {
			const code = [
				'// @workaround(pinia >= 2.3.0): Bypass bug with secret=my-secret-key-123',
				'// TODO: Temporary apiKey: "sk-abcdef1234567890abcdef" for testing'
			].join('\n')

			const annotations = extractAnnotations(code, 'other', 'composables/useAuth.ts')

			expect(annotations[0].message).not.toContain('my-secret-key-123')
			expect(annotations[0].message).toContain('secret=<redacted>')
			expect(annotations[1].message).not.toContain('sk-abcdef1234567890abcdef')
			expect(annotations[1].message).toContain('apiKey: <redacted>')
		})
	})

	describe('End-to-End inspectProject surfacing', () => {
		let e2eDir: string

		beforeEach(() => {
			e2eDir = mkdtempSync(join(tmpdir(), 'katlux-inspect-e2e-'))

			writeFileSync(
				join(e2eDir, 'package.json'),
				JSON.stringify({
					name: 'e2e-app',
					dependencies: {
						vue: '^3.5.0',
						nuxt: '^3.15.0',
						'@katlux/toolkit': '^0.1.0-alpha.24',
						pinia: '^2.3.1',
						'vue-router': '^4.2.0'
					}
				})
			)
			writeFileSync(join(e2eDir, 'nuxt.config.ts'), 'export default {}')
			setTestServerRoot(e2eDir)

			mkdirSync(join(e2eDir, 'node_modules/pinia'), { recursive: true })
			writeFileSync(
				join(e2eDir, 'node_modules/pinia/package.json'),
				JSON.stringify({ name: 'pinia', version: '2.3.1' })
			)
			mkdirSync(join(e2eDir, 'node_modules/vue-router'), { recursive: true })
			writeFileSync(
				join(e2eDir, 'node_modules/vue-router/package.json'),
				JSON.stringify({ name: 'vue-router', version: '4.2.0' })
			)

			mkdirSync(join(e2eDir, 'pages'), { recursive: true })
			writeFileSync(
				join(e2eDir, 'pages/orders.vue'),
				`<template>
  <div><KDatatable id="orders-grid" /></div>
</template>
<script setup lang="ts">
// @workaround(pinia >= 2.3.0) [TASK-062]: Remove manual store hydration cast
// @workaround(vue-router >= 4.5.0) [TASK-063]: Use typed route params
// TODO [TASK-061]: Replace custom filter with KDatePicker range mode
// FIXME: Handle empty dataset edge case
const orders = ref([])
</script>`
			)
		})

		afterEach(() => {
			setTestServerRoot(process.cwd())
			clearWorkspaceIndexCache()
			if (existsSync(e2eDir)) {
				rmSync(e2eDir, { recursive: true, force: true })
			}
		})

		it('surfaces Actionable Workarounds in scope: overview when ready', async () => {
			const resText = await handleInspectProject({
				scope: 'overview',
				format: 'text',
				cwd: e2eDir
			})

			expect(resText.isError).toBeFalsy()
			const text = resText.content[0].text

			expect(text).toContain('⚡ Actionable Workarounds (1 ready to refactor after package update):')
			expect(text).toContain('pages/orders.vue:5 [pinia@2.3.1 >= 2.3.0] [TASK-062]: Remove manual store hydration cast')
			expect(text).not.toContain('vue-router@4.2.0')

			const resJson = await handleInspectProject({
				scope: 'overview',
				format: 'json',
				cwd: e2eDir
			})
			expect(resJson.isError).toBeFalsy()
			const parsed = JSON.parse(resJson.content[0].text)
			expect(parsed.actionableWorkarounds).toHaveLength(1)
			expect(parsed.actionableWorkarounds[0]).toMatchObject({
				file: 'pages/orders.vue',
				line: 5,
				packageName: 'pinia',
				installedVersion: '2.3.1',
				targetVersion: '2.3.0',
				taskId: 'TASK-062'
			})
		})

		it('emits zero extra lines in scope: overview when no workarounds are ready', async () => {
			writeFileSync(
				join(e2eDir, 'package.json'),
				JSON.stringify({
					name: 'e2e-app',
					dependencies: {
						vue: '^3.5.0',
						nuxt: '^3.15.0',
						'@katlux/toolkit': '^0.1.0-alpha.24',
						pinia: '^2.2.4',
						'vue-router': '^4.2.0'
					}
				})
			)
			clearWorkspaceIndexCache()

			const resText = await handleInspectProject({
				scope: 'overview',
				format: 'text',
				cwd: e2eDir
			})

			expect(resText.isError).toBeFalsy()
			const text = resText.content[0].text
			expect(text).not.toContain('⚡ Actionable Workarounds')
			expect(text).not.toContain('READY_TO_REFACTOR')
		})

		it('surfaces ready and blocked badges in scope: slice', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'orders',
				cwd: e2eDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			expect(text).toContain('Linked TODO Tasks & Annotations:')
			expect(text).toContain('[⚡ READY TO REFACTOR: pinia@2.3.1 >= 2.3.0] [TASK-062]: Remove manual store hydration cast')
			expect(text).toContain('[⏳ BLOCKED: vue-router@4.2.0 >= 4.5.0 — keep workaround] [TASK-063]: Use typed route params')
			expect(text).toContain('[TODO] [TASK-061]: Replace custom filter with KDatePicker range mode')
			expect(text).toContain('[FIXME]: Handle empty dataset edge case')
		})

		it('excludes @workaround annotations inside *.spec.ts test files from scope: overview', async () => {
			mkdirSync(join(e2eDir, 'tests'), { recursive: true })
			writeFileSync(
				join(e2eDir, 'tests/fixture.spec.ts'),
				`// @workaround(pinia >= 2.3.0) [TASK-999]: Test fixture workaround should never appear in overview\nconst x = 1\n`
			)
			clearWorkspaceIndexCache()

			const resJson = await handleInspectProject({
				scope: 'overview',
				format: 'json',
				cwd: e2eDir
			})
			expect(resJson.isError).toBeFalsy()
			const parsed = JSON.parse(resJson.content[0].text)
			expect(parsed.actionableWorkarounds).toHaveLength(1)
			expect(parsed.actionableWorkarounds[0].file).toBe('pages/orders.vue')
		})

		it('caps single-file slice traversal to 1 hop and confines traversal to the seed package', async () => {
			mkdirSync(join(e2eDir, 'packages/pkg-a/src'), { recursive: true })
			mkdirSync(join(e2eDir, 'packages/pkg-b/src'), { recursive: true })
			writeFileSync(
				join(e2eDir, 'package.json'),
				JSON.stringify({ name: 'mono', workspaces: ['packages/*'] })
			)
			writeFileSync(join(e2eDir, 'packages/pkg-a/src/targetLeaf.ts'), `export function getLeafVal(): number { return 42 }\n`)
			writeFileSync(
				join(e2eDir, 'packages/pkg-a/src/index.ts'),
				`import { getLeafVal } from './targetLeaf.js'\nimport { getUnrelatedVal } from './unrelatedAnalyzer.js'\nexport function pkgAEntry(): number { return getLeafVal() + getUnrelatedVal() }\n`
			)
			writeFileSync(join(e2eDir, 'packages/pkg-a/src/unrelatedAnalyzer.ts'), `export function getUnrelatedVal(): number { return 99 }\n`)
			writeFileSync(
				join(e2eDir, 'packages/pkg-b/src/consumer.ts'),
				`import { getLeafVal } from '../../pkg-a/src/targetLeaf.js'\nexport function pkgBConsumer(): number { return getLeafVal() }\n`
			)
			clearWorkspaceIndexCache()

			const res = await handleInspectProject({
				scope: 'slice',
				target: 'targetLeaf.ts',
				cwd: e2eDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('packages/pkg-a/src/targetLeaf.ts')
			expect(text).toContain('packages/pkg-a/src/index.ts')
			expect(text).not.toContain('unrelatedAnalyzer.ts')
			expect(text).not.toContain('packages/pkg-b/src/consumer.ts')
		})
	})
})

