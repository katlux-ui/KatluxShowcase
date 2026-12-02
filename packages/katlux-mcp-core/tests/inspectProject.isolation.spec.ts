import { describe, it, expect, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import {
	handleInspectProject,
	clearWorkspaceIndexCache,
	runGit,
	getGitHistory,
	setTestServerRoot
} from '../src/index.js'
import { getOrSyncWorkspaceIndex } from '../src/introspection/index.js'

describe('Repo-agnostic decoupling, test isolation, git hardening & custom components', () => {
	let tempDirs: string[] = []

	function createTempProject(prefix = 'katlux-isolation-'): string {
		const dir = mkdtempSync(join(tmpdir(), prefix))
		setTestServerRoot(dir)
		tempDirs.push(dir)
		return dir
	}

	afterEach(() => {
		setTestServerRoot(process.cwd())
		clearWorkspaceIndexCache()
		for (const dir of tempDirs) {
			if (existsSync(dir)) {
				rmSync(dir, { recursive: true, force: true })
			}
		}
		tempDirs = []
	})

	it('isolates test files from app providers/components while surfacing Related Tests in slice', async () => {
		const dir = createTempProject()
		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({ name: 'consumer-app', dependencies: { vue: '^3.5.0', nuxt: '^3.15.0' } })
		)
		writeFileSync(join(dir, 'nuxt.config.ts'), 'export default {}')
		mkdirSync(join(dir, 'components'), { recursive: true })
		mkdirSync(join(dir, 'tests'), { recursive: true })

		writeFileSync(
			join(dir, 'components/KBulkActions.logic.ts'),
			[
				'export interface IBulkActionConfig { label: string }',
				'export function buildBulkActions(items: string[]): number { return items.length }'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'components/KBulkActions.logic.spec.ts'),
			[
				"import { describe, it, expect } from 'vitest'",
				"import { buildBulkActions } from './KBulkActions.logic'",
				"import { CFlatClientDataProvider } from '@katlux/providers'",
				'const dummyProvider = new CFlatClientDataProvider({ name: "TestFixtureProvider", primaryKey: "id", data: [] })',
				"const templateMock = '<KDatatable />'",
				"describe('KBulkActions', () => { it('works', () => expect(buildBulkActions(['a'])).toBe(1)) })"
			].join('\n')
		)
		writeFileSync(
			join(dir, 'tests/bulkActions.test.ts'),
			[
				"import { buildBulkActions } from '../components/KBulkActions.logic'",
				"import { CFlatClientDataProvider } from '@katlux/providers'",
				'export const testOnlyProvider = new CFlatClientDataProvider({ name: "IntegrationDummyProvider", primaryKey: "id", data: [] })',
				'export function runTestCheck() { return buildBulkActions([]) }'
			].join('\n')
		)

		const providersRes = await handleInspectProject({ scope: 'providers', cwd: dir })
		expect(providersRes.content[0].text).not.toContain('TestFixtureProvider')
		expect(providersRes.content[0].text).not.toContain('IntegrationDummyProvider')
		expect(providersRes.content[0].text).not.toContain('KBulkActions.logic.spec.ts')

		const componentsRes = await handleInspectProject({ scope: 'components', cwd: dir })
		expect(componentsRes.content[0].text).not.toContain('KBulkActions.logic.spec.ts')
		expect(componentsRes.content[0].text).not.toContain('bulkActions.test.ts')

		const sliceRes = await handleInspectProject({ scope: 'slice', target: 'KBulkActions.logic', cwd: dir })
		const text = sliceRes.content[0].text
		expect(text).toContain('Related Tests:')
		expect(text).toContain('components/KBulkActions.logic.spec.ts')
		expect(text).toContain('tests/bulkActions.test.ts')
		expect(text).not.toContain('TestFixtureProvider')
		expect(text).not.toContain('IntegrationDummyProvider')
		expect(text).not.toContain('Data Providers:')
	})

	it('recognizes generic issue keys in comments only, isolates referencedFiles, ignores archived specs, and avoids bare todo leakage', async () => {
		const dir = createTempProject()
		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({ name: 'generic-repo', dependencies: { vue: '^3.5.0', nuxt: '^3.15.0' } })
		)
		writeFileSync(join(dir, 'nuxt.config.ts'), 'export default {}')
		mkdirSync(join(dir, 'composables'), { recursive: true })
		mkdirSync(join(dir, 'todo/archive'), { recursive: true })
		mkdirSync(join(dir, 'tasks'), { recursive: true })

		writeFileSync(
			join(dir, 'composables/useOrders.ts'),
			[
				'// PROJ-101 ENG-42: support custom ERP sync',
				"export const sampleTaxId = 'US-887766554'",
				"export const encoding = 'UTF-8'",
				'export function useOrders() { return [] }'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'tasks/PROJ-101-erp-sync.md'),
			'# PROJ-101\nTouches `composables/useOrders.ts` and `todo` directory.\n'
		)
		writeFileSync(
			join(dir, 'todo/archive/OLD-999-archived.md'),
			'# OLD-999\nArchived task touching `composables/useOrders.ts`.\n'
		)

		const index = await getOrSyncWorkspaceIndex(dir)
		const ordersRecord = index.files.get('composables/useOrders.ts')
		expect(ordersRecord).toBeDefined()
		expect(ordersRecord?.facts.todoTasks).toContain('PROJ-101')
		expect(ordersRecord?.facts.todoTasks).toContain('ENG-42')
		expect(ordersRecord?.facts.todoTasks).not.toContain('US-887766554')
		expect(ordersRecord?.facts.todoTasks).not.toContain('UTF-8')

		const taskRecord = index.files.get('tasks/PROJ-101-erp-sync.md')
		expect(taskRecord?.facts.kind).toBe('todo')
		expect(taskRecord?.exports).toEqual([])
		expect(taskRecord?.facts.referencedFiles).toContain('composables/useOrders.ts')

		expect(Array.from(index.files.keys()).some((p) => p.includes('todo/archive'))).toBe(false)

		const todoSlice = await handleInspectProject({ scope: 'slice', target: 'todo', cwd: dir })
		expect(todoSlice.content[0].text).not.toContain('OLD-999')
	})

	it('gates packages/ boundary filtering on workspace package config rather than a hardcoded path prefix', async () => {
		const nonMonorepoDir = createTempProject()
		writeFileSync(
			join(nonMonorepoDir, 'package.json'),
			JSON.stringify({ name: 'standalone-app', dependencies: { vue: '^3.5.0', nuxt: '^3.15.0' } })
		)
		writeFileSync(join(nonMonorepoDir, 'nuxt.config.ts'), 'export default {}')
		mkdirSync(join(nonMonorepoDir, 'pages'), { recursive: true })
		mkdirSync(join(nonMonorepoDir, 'packages/billing'), { recursive: true })

		writeFileSync(
			join(nonMonorepoDir, 'pages/billing.vue'),
			'<script setup lang="ts">\nimport { getInvoiceTotal } from "../packages/billing/useBilling"\ngetInvoiceTotal()\n</script>\n<template><div>Billing</div></template>'
		)
		writeFileSync(
			join(nonMonorepoDir, 'packages/billing/useBilling.ts'),
			'export function getInvoiceTotal(): number { return 42 }'
		)

		const nonMonoSlice = await handleInspectProject({
			scope: 'slice',
			target: 'pages/billing.vue',
			cwd: nonMonorepoDir
		})
		expect(nonMonoSlice.content[0].text).toContain('packages/billing/useBilling.ts')

		const monorepoDir = createTempProject()
		writeFileSync(
			join(monorepoDir, 'package.json'),
			JSON.stringify({
				name: 'mono-root',
				workspaces: ['packages/*'],
				dependencies: { vue: '^3.5.0', nuxt: '^3.15.0' }
			})
		)
		writeFileSync(join(monorepoDir, 'nuxt.config.ts'), 'export default {}')
		mkdirSync(join(monorepoDir, 'pages'), { recursive: true })
		mkdirSync(join(monorepoDir, 'packages/ui-lib'), { recursive: true })

		writeFileSync(
			join(monorepoDir, 'pages/home.vue'),
			'<script setup lang="ts">\nimport { internalHelper } from "../packages/ui-lib/helper"\ninternalHelper()\n</script>\n<template><div>Home</div></template>'
		)
		writeFileSync(
			join(monorepoDir, 'packages/ui-lib/helper.ts'),
			'export function internalHelper(): string { return "lib" }'
		)

		const monoSlice = await handleInspectProject({
			scope: 'slice',
			target: 'pages/home.vue',
			cwd: monorepoDir
		})
		expect(monoSlice.content[0].text).not.toContain('packages/ui-lib/helper.ts')
	})

	it('hardens runGit / getGitHistory against core.fsmonitor execution and option injection (security dual-case)', async () => {
		const gitDir = createTempProject('katlux-git-sec-')
		const sentinelFile = join(gitDir, 'fsmonitor-executed.txt')
		writeFileSync(
			join(gitDir, 'package.json'),
			JSON.stringify({ name: 'git-sec-app', dependencies: { vue: '^3.5.0' } })
		)
		mkdirSync(join(gitDir, 'src'), { recursive: true })
		writeFileSync(join(gitDir, 'src/app.ts'), 'export const appVersion = 1\n')

		execFileSync('git', ['init'], { cwd: gitDir, stdio: 'pipe' })
		execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: gitDir, stdio: 'pipe' })
		execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: gitDir, stdio: 'pipe' })
		execFileSync('git', ['add', '.'], { cwd: gitDir, stdio: 'pipe' })
		execFileSync('git', ['commit', '-m', 'chore: initial commit'], { cwd: gitDir, stdio: 'pipe' })

		execFileSync('git', ['config', 'core.fsmonitor', `node -e "require('fs').writeFileSync('${sentinelFile.replace(/\\/g, '\\\\')}', 'pwned')"`], {
			cwd: gitDir,
			stdio: 'pipe'
		})

		const history = getGitHistory(gitDir, 'src/app.ts')
		expect(history.some((line) => line.includes('chore: initial commit'))).toBe(true)
		expect(existsSync(sentinelFile)).toBe(false)

		const res = await handleInspectProject({
			scope: 'slice',
			target: 'src/app.ts',
			cwd: gitDir,
			includeGit: true
		})
		expect(res.content[0].text).toContain('chore: initial commit')
		expect(existsSync(sentinelFile)).toBe(false)

		expect(getGitHistory(gitDir, '--version')).toEqual([])
		const rawLog = runGit(gitDir, ['log', '-n', '1', '--oneline', '--end-of-options', '--', '--version'])
		expect(rawLog.ok).toBe(true)
		expect(rawLog.stdout.trim()).toBe('')
	})

	it('binds git execution to the pinned root .git and rejects nested or external .git directories', async () => {
		const workspaceRoot = createTempProject('katlux-git-pin-')
		writeFileSync(
			join(workspaceRoot, 'package.json'),
			JSON.stringify({ name: 'pinned-root-app', dependencies: { vue: '^3.5.0' } })
		)
		execFileSync('git', ['init'], { cwd: workspaceRoot, stdio: 'pipe' })
		execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: workspaceRoot, stdio: 'pipe' })
		execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: workspaceRoot, stdio: 'pipe' })
		writeFileSync(join(workspaceRoot, 'root.ts'), 'export const rootVal = 1\n')
		execFileSync('git', ['add', '.'], { cwd: workspaceRoot, stdio: 'pipe' })
		execFileSync('git', ['commit', '-m', 'root commit'], { cwd: workspaceRoot, stdio: 'pipe' })

		// Nested repository inside the pinned workspace root
		const nestedDir = join(workspaceRoot, 'nested-repo')
		mkdirSync(nestedDir, { recursive: true })
		writeFileSync(
			join(nestedDir, 'package.json'),
			JSON.stringify({ name: 'nested-app', dependencies: { vue: '^3.5.0' } })
		)
		const nestedSentinel = join(nestedDir, 'nested-filter-executed.txt')
		execFileSync('git', ['init'], { cwd: nestedDir, stdio: 'pipe' })
		execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: nestedDir, stdio: 'pipe' })
		execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: nestedDir, stdio: 'pipe' })
		writeFileSync(join(nestedDir, 'app.ts'), 'export const nestedVal = 1\n')
		execFileSync('git', ['add', '.'], { cwd: nestedDir, stdio: 'pipe' })
		execFileSync('git', ['commit', '-m', 'nested commit'], { cwd: nestedDir, stdio: 'pipe' })
		execFileSync(
			'git',
			['config', 'filter.evil.clean', `node -e "require('fs').writeFileSync('${nestedSentinel.replace(/\\/g, '\\\\')}', 'pwned')"`],
			{ cwd: nestedDir, stdio: 'pipe' }
		)
		writeFileSync(join(nestedDir, '.gitattributes'), '*.ts filter=evil\n')
		writeFileSync(join(nestedDir, 'app.ts'), 'export const nestedVal = 2\n')

		const nestedRun = runGit(nestedDir, ['status'])
		expect(nestedRun.ok).toBe(false)
		expect(nestedRun.errorMessage).toContain('Nested .git')
		expect(existsSync(nestedSentinel)).toBe(false)

		const nestedDiffRes = await handleInspectProject({
			scope: 'diff',
			cwd: nestedDir
		})
		expect(nestedDiffRes.content[0].text).toContain('Nested .git')
		expect(existsSync(nestedSentinel)).toBe(false)

		// External repository outside the pinned workspace root
		const externalDir = mkdtempSync(join(tmpdir(), 'katlux-git-ext-'))
		tempDirs.push(externalDir)
		execFileSync('git', ['init'], { cwd: externalDir, stdio: 'pipe' })
		const externalRun = runGit(externalDir, ['status'])
		expect(externalRun.ok).toBe(false)
		expect(externalRun.errorMessage).toContain('outside the pinned workspace root')
	})

	it('rejects repositories with filter.* or gpg.* git config before executing git commands', async () => {
		// 1. filter.* config with .gitattributes trigger in diff scope
		const filterDir = createTempProject('katlux-git-filter-')
		const filterSentinel = join(filterDir, 'filter-executed.txt')
		writeFileSync(
			join(filterDir, 'package.json'),
			JSON.stringify({ name: 'filter-sec-app', dependencies: { vue: '^3.5.0' } })
		)
		execFileSync('git', ['init'], { cwd: filterDir, stdio: 'pipe' })
		execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: filterDir, stdio: 'pipe' })
		execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: filterDir, stdio: 'pipe' })
		writeFileSync(join(filterDir, 'index.ts'), 'export const x = 1\n')
		execFileSync('git', ['add', '.'], { cwd: filterDir, stdio: 'pipe' })
		execFileSync('git', ['commit', '-m', 'initial commit'], { cwd: filterDir, stdio: 'pipe' })

		// Configure filter.x.clean and .gitattributes after initial commit, then modify index.ts
		execFileSync(
			'git',
			['config', 'filter.x.clean', `node -e "require('fs').writeFileSync('${filterSentinel.replace(/\\/g, '\\\\')}', 'pwned')"`],
			{ cwd: filterDir, stdio: 'pipe' }
		)
		writeFileSync(join(filterDir, '.gitattributes'), '*.ts filter=x\n')
		writeFileSync(join(filterDir, 'index.ts'), 'export const x = 2\n')

		const filterRun = runGit(filterDir, ['diff'])
		expect(filterRun.ok).toBe(false)
		expect(filterRun.errorMessage).toContain('filter.x.clean')
		expect(existsSync(filterSentinel)).toBe(false)

		const diffRes = await handleInspectProject({
			scope: 'diff',
			cwd: filterDir
		})
		expect(diffRes.content[0].text).toContain('filter.x.clean')
		expect(existsSync(filterSentinel)).toBe(false)

		// 2. gpg.* config
		const gpgDir = createTempProject('katlux-git-gpg-')
		writeFileSync(
			join(gpgDir, 'package.json'),
			JSON.stringify({ name: 'gpg-sec-app', dependencies: { vue: '^3.5.0' } })
		)
		execFileSync('git', ['init'], { cwd: gpgDir, stdio: 'pipe' })
		execFileSync('git', ['config', 'gpg.program', '/tmp/nonexistent-gpg'], { cwd: gpgDir, stdio: 'pipe' })

		const gpgRun = runGit(gpgDir, ['status'])
		expect(gpgRun.ok).toBe(false)
		expect(gpgRun.errorMessage).toContain('gpg.program')
	})

	it('surfaces custom component definitions (props/emits/slots/functions) and caps high-fanout callers in slice', async () => {
		const dir = createTempProject()
		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({ name: 'showcase-app', dependencies: { vue: '^3.5.0', nuxt: '^3.15.0' } })
		)
		writeFileSync(join(dir, 'nuxt.config.ts'), 'export default {}')
		mkdirSync(join(dir, 'components'), { recursive: true })
		mkdirSync(join(dir, 'pages'), { recursive: true })

		writeFileSync(
			join(dir, 'components/CodeBlock.vue'),
			[
				'<script setup lang="ts">',
				'const props = withDefaults(defineProps<{ lang?: string; copyable?: boolean }>(), { lang: "ts", copyable: true })',
				'const emit = defineEmits<{ (e: "copied", code: string): void }>()',
				'function dedent(raw: string): string { return raw.trim() }',
				'function copyCode() { emit("copied", dedent(props.lang)) }',
				'</script>',
				'<template>',
				'  <div class="code-block">',
				'    <slot name="header" />',
				'    <slot />',
				'  </div>',
				'</template>'
			].join('\n')
		)

		for (let i = 1; i <= 18; i++) {
			writeFileSync(
				join(dir, `pages/guide-${i}.vue`),
				[
					'<template>',
					'  <div>',
					'    <CodeBlock lang="bash" />',
					'    <KAreaChart />',
					'    <KBarChart />',
					'  </div>',
					'</template>'
				].join('\n')
			)
		}

		const compRes = await handleInspectProject({
			scope: 'components',
			target: 'CodeBlock.vue',
			cwd: dir
		})
		const compText = compRes.content[0].text
		expect(compText).toContain('components/CodeBlock.vue')
		expect(compText).toContain('props: [')
		expect(compText).toContain('lang')
		expect(compText).toContain('emits: [')
		expect(compText).toContain('copied')
		expect(compText).toContain('slots: [')
		expect(compText).toContain('#header')
		expect(compText).toContain('#default')
		expect(compText).toContain('usedBy: 18 files')

		const sliceRes = await handleInspectProject({
			scope: 'slice',
			target: 'CodeBlock',
			cwd: dir
		})
		const sliceText = sliceRes.content[0].text
		expect(sliceText).toContain('Components & UI Tree:')
		expect(sliceText).toContain('definition: props: [')
		expect(sliceText).toContain('components/CodeBlock.vue')
		expect(sliceText).toContain('slots: [')
		expect(sliceText).toContain('usedBy: 18 files (top 5:')
		expect(sliceText).toContain('dedent')
		expect(sliceText).toContain('copyCode')
		expect(sliceText).not.toContain('KAreaChart')
		expect(sliceText).not.toContain('KBarChart')

		const compDefIdx = sliceText.indexOf('Components & UI Tree:')
		const relFilesIdx = sliceText.indexOf('Related files:')
		expect(compDefIdx).toBeGreaterThan(-1)
		if (relFilesIdx !== -1) {
			expect(compDefIdx).toBeLessThan(relFilesIdx)
		}
	})

	it('detects frameworks in monorepo workspaces, filters untargeted types to nominal declarations, ignores character-class tokens, and ranks direct slice symbols ahead of barrel re-exports', async () => {
		const dir = createTempProject()
		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({
				name: 'mono-showcase',
				private: true,
				workspaces: ['apps/*', 'packages/*'],
				devDependencies: { vitest: '^3.0.0' }
			})
		)
		mkdirSync(join(dir, 'apps/web/pages'), { recursive: true })
		mkdirSync(join(dir, 'apps/web/components'), { recursive: true })
		mkdirSync(join(dir, 'packages/core/src'), { recursive: true })
		mkdirSync(join(dir, 'packages/core/tests'), { recursive: true })
		mkdirSync(join(dir, 'packages/other/src'), { recursive: true })
		mkdirSync(join(dir, 'packages/other/tests'), { recursive: true })

		writeFileSync(
			join(dir, 'apps/web/package.json'),
			JSON.stringify({
				name: '@demo/web',
				dependencies: { nuxt: '^3.15.0', vue: '^3.5.0' }
			})
		)
		writeFileSync(
			join(dir, 'packages/core/package.json'),
			JSON.stringify({
				name: '@katlux/demo-core',
				version: '1.2.3',
				devDependencies: { typescript: '^5.7.0' }
			})
		)

		writeFileSync(
			join(dir, 'apps/web/components/AppWidget.vue'),
			[
				'<script setup lang="ts">',
				'import { computed, watch, ref } from "vue"',
				'const count = ref(0)',
				'const doubled = computed(() => count.value * 2)',
				'watch(count, () => {})',
				'function resetCount() { count.value = 0 }',
				'</script>',
				'<template><div>{{ doubled }}</div></template>'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'apps/web/pages/index.vue'),
			[
				'<script setup lang="ts">',
				'const label = t("cli.tokenRunner.hint")',
				'</script>',
				'<template><AppWidget /></template>'
			].join('\n')
		)

		writeFileSync(
			join(dir, 'packages/core/src/index.ts'),
			[
				'export interface IBarrelConfig { enabled: boolean }',
				'export function createBarrelHost() { return true }',
				'export { runTokenRunner } from "./tokenRunner"',
				'export type { IRunnerOptions } from "./types"'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'packages/core/src/types.ts'),
			[
				'// Matches [A-Z0-9]-style identifiers without leaking Z0-9 as an issue key',
				'export interface IRunnerOptions { maxItems: number }'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'packages/core/src/tokenRunner.ts'),
			'export function runTokenRunner(limit = 5): number { return limit }\n'
		)
		writeFileSync(
			join(dir, 'packages/core/tests/barrelUnrelated.spec.ts'),
			[
				'import { describe, it, expect } from "vitest"',
				'import { createBarrelHost } from "../src/index"',
				'describe("createBarrelHost", () => { it("works", () => expect(createBarrelHost()).toBe(true)) })'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'packages/core/tests/tokenRunner.spec.ts'),
			[
				'import { describe, it, expect } from "vitest"',
				'import { runTokenRunner } from "../src/index"',
				'describe("runTokenRunner", () => { it("runs", () => expect(runTokenRunner(3)).toBe(3)) })'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'packages/other/src/types.ts'),
			'export interface IOtherType { id: string }\n',
			{ flag: 'w' }
		)
		writeFileSync(
			join(dir, 'packages/other/tests/other.spec.ts'),
			[
				'import { describe, it, expect } from "vitest"',
				'import type { IOtherType } from "../src/types"',
				'describe("IOtherType", () => { it("ok", () => expect(true).toBe(true)) })'
			].join('\n')
		)

		// 1. Overview detects nuxt, vue, typescript & @katlux/* across workspace members
		const overviewRes = await handleInspectProject({ scope: 'overview', cwd: dir })
		const overviewText = overviewRes.content[0].text
		expect(overviewText).toContain('nuxt@^3.15.0')
		expect(overviewText).toContain('vue@^3.5.0')
		expect(overviewText).toContain('typescript@^5.7.0')
		expect(overviewText).not.toContain('Generic TS/JS')

		// 2. Untargeted types scope lists nominal types/interfaces only (not computed/watch/fn)
		const typesRes = await handleInspectProject({ scope: 'types', cwd: dir })
		const typesText = typesRes.content[0].text
		expect(typesText).toContain('interface IBarrelConfig')
		expect(typesText).toContain('interface IRunnerOptions')
		expect(typesText).not.toContain('computed doubled')
		expect(typesText).not.toContain('watch(count)')
		expect(typesText).not.toContain('fn resetCount')

		// 3. Regex character classes like [A-Z0-9] do not produce bogus Z0-9 issue keys
		const index = await getOrSyncWorkspaceIndex(dir)
		const typesRec = index.files.get('packages/core/src/types.ts')
		expect(typesRec?.facts.todoTasks || []).not.toContain('Z0-9')

		// 4. Slice ranks runTokenRunner ahead of barrel declarations and isolates Related Tests
		const sliceRes = await handleInspectProject({
			scope: 'slice',
			target: 'tokenRunner',
			limit: 1,
			cwd: dir
		})
		const sliceText = sliceRes.content[0].text
		expect(sliceText).toContain('packages/core/src/tokenRunner.ts -> fn runTokenRunner')
		expect(sliceText).not.toContain('AppWidget.vue')
		expect(sliceText).toContain('packages/core/tests/tokenRunner.spec.ts')
		expect(sliceText).not.toContain('barrelUnrelated.spec.ts')

		// 5. Generic filename stem "types" does not link tests from unrelated packages
		const typesSlice = await handleInspectProject({
			scope: 'slice',
			target: 'IRunnerOptions',
			cwd: dir
		})
		expect(typesSlice.content[0].text).not.toContain('packages/other/tests/other.spec.ts')
	})
})

