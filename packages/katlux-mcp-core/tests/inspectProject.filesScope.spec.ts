import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	unlinkSync,
	utimesSync,
	writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import {
	clearWorkspaceIndexCache,
	getOrSyncWorkspaceIndex,
	handleInspectProject,
	setTestServerRoot
} from '../src/index.js'

describe('RAM-Indexed Workspace File & Text Lookup, SFC Sections, Budget & Security', () => {
	const createdDirs: string[] = []
	const originalBudget = process.env.KATLUX_MCP_BUDGET

	function makeWorkspace(prefix = 'katlux-files-scope-'): string {
		const dir = mkdtempSync(join(tmpdir(), prefix))
		setTestServerRoot(dir)
		createdDirs.push(dir)
		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify(
				{
					name: 'files-lookup-fixture',
					scripts: {
						'cli:sync': 'node bin/sync-assets.mjs --dry-run',
						test: 'vitest run'
					},
					dependencies: { vue: '^3.5.0', nuxt: '^3.15.0' }
				},
				null,
				2
			)
		)
		return dir
	}

	beforeEach(() => {
		clearWorkspaceIndexCache()
		delete process.env.KATLUX_MCP_BUDGET
	})

	afterEach(() => {
		if (originalBudget === undefined) {
			delete process.env.KATLUX_MCP_BUDGET
		} else {
			process.env.KATLUX_MCP_BUDGET = originalBudget
		}
		setTestServerRoot(process.cwd())
		clearWorkspaceIndexCache()
		while (createdDirs.length > 0) {
			const dir = createdDirs.pop()!
			if (existsSync(dir)) {
				rmSync(dir, { recursive: true, force: true })
			}
		}
	})

	describe('CLI script, markdown doc, and config file discovery & text lookup', () => {
		it('discovers bin/*.mjs scripts via glob and searches literal text in RAM without shell grep', async () => {
			const dir = makeWorkspace()
			mkdirSync(join(dir, 'bin'), { recursive: true })
			mkdirSync(join(dir, 'packages/cli-pkg/bin'), { recursive: true })
			mkdirSync(join(dir, 'docs'), { recursive: true })

			writeFileSync(
				join(dir, 'bin/sync-assets.mjs'),
				[
					'#!/usr/bin/env node',
					'const SYNC_BANNER = "KAT_ASSET_SYNC_READY"',
					'console.log(SYNC_BANNER)'
				].join('\n')
			)
			writeFileSync(
				join(dir, 'packages/cli-pkg/bin/release.mjs'),
				[
					'#!/usr/bin/env node',
					'export function runRelease() {',
					'  return "dry-run-ok"',
					'}'
				].join('\n')
			)
			writeFileSync(
				join(dir, 'README.md'),
				[
					'# Workspace Guide',
					'',
					'Run `npm run cli:sync` to verify asset generation.',
					'Set `KAT_TIMEOUT_MS=5000` when running offline.'
				].join('\n')
			)
			writeFileSync(
				join(dir, 'docs/architecture.md'),
				[
					'# Architecture Notes',
					'',
					'The `KAT_ASSET_SYNC_READY` sentinel confirms CLI bootstrap.'
				].join('\n')
			)
			writeFileSync(
				join(dir, 'tsconfig.json'),
				JSON.stringify({ compilerOptions: { strict: true, target: 'ES2022' } }, null, 2)
			)

			const globRes = await handleInspectProject({
				scope: 'files',
				target: 'bin/*.mjs',
				cwd: dir
			})
			expect(globRes.isError).toBeFalsy()
			const globText = globRes.content[0].text
			expect(globText).toContain('bin/sync-assets.mjs')
			expect(globText).toContain('packages/cli-pkg/bin/release.mjs')
			expect(globText).not.toContain('README.md')

			const literalRes = await handleInspectProject({
				scope: 'files',
				target: 'KAT_ASSET_SYNC_READY',
				cwd: dir
			})
			expect(literalRes.isError).toBeFalsy()
			const literalText = literalRes.content[0].text
			expect(literalText).toContain('bin/sync-assets.mjs')
			expect(literalText).toContain('L2: const SYNC_BANNER = "KAT_ASSET_SYNC_READY"')
			expect(literalText).toContain('docs/architecture.md (doc')
			expect(literalText).toContain('L3: The `KAT_ASSET_SYNC_READY` sentinel confirms CLI bootstrap.')

			const docKindRes = await handleInspectProject({
				scope: 'files',
				target: 'kind:doc KAT_TIMEOUT_MS',
				includeCode: true,
				cwd: dir
			})
			expect(docKindRes.isError).toBeFalsy()
			const docText = docKindRes.content[0].text
			expect(docText).toContain('README.md (doc')
			expect(docText).toContain('L4: Set `KAT_TIMEOUT_MS=5000` when running offline.')
			expect(docText).toContain('```md')
			expect((docKindRes.content[0] as { _meta?: Record<string, unknown> })._meta).toMatchObject({
				untrustedWorkspaceContent: true,
				includesSourceCode: true
			})

			const jsonRes = await handleInspectProject({
				scope: 'files',
				target: 'path:tsconfig.json',
				format: 'json',
				cwd: dir
			})
			expect(jsonRes.isError).toBeFalsy()
			const parsed = JSON.parse(jsonRes.content[0].text)
			expect(parsed.total).toBe(1)
			expect(parsed.files[0]).toMatchObject({
				filePath: 'tsconfig.json',
				kind: 'config',
				pathMatch: true
			})

			const sliceMdRes = await handleInspectProject({
				scope: 'slice',
				target: 'README.md',
				cwd: dir
			})
			expect(sliceMdRes.isError).toBeFalsy()
			expect(sliceMdRes.content[0].text).toContain('Matched Files:')
			expect(sliceMdRes.content[0].text).toContain('README.md (doc')
		})

		it('updates RAM text index on warm sync when files change or are deleted', async () => {
			const dir = makeWorkspace()
			writeFileSync(join(dir, 'README.md'), '# Initial\nMARKER_ALPHA\n')

			const first = await handleInspectProject({
				scope: 'files',
				target: 'text:MARKER_ALPHA',
				cwd: dir
			})
			expect(first.content[0].text).toContain('README.md')

			const nextTime = new Date(Date.now() + 2000)
			writeFileSync(join(dir, 'README.md'), '# Updated\nMARKER_BETA\n')
			utimesSync(join(dir, 'README.md'), nextTime, nextTime)

			const secondOld = await handleInspectProject({
				scope: 'files',
				target: 'text:MARKER_ALPHA',
				cwd: dir
			})
			expect(secondOld.content[0].text).toContain('No workspace files matched')

			const secondNew = await handleInspectProject({
				scope: 'files',
				target: 'text:MARKER_BETA',
				cwd: dir
			})
			expect(secondNew.content[0].text).toContain('README.md')
			expect(secondNew.content[0].text).toContain('L2: MARKER_BETA')

			unlinkSync(join(dir, 'README.md'))
			const afterDelete = await handleInspectProject({
				scope: 'files',
				target: 'text:MARKER_BETA',
				cwd: dir
			})
			expect(afterDelete.content[0].text).toContain('No workspace files matched')
		})
	})

	describe('Vue SFC section headers in slice and components scopes', () => {
		it('surfaces exact <template>, <script>, and <style> [Lstart-Lend] ranges in both components and slice', async () => {
			const dir = makeWorkspace()
			mkdirSync(join(dir, 'components'), { recursive: true })
			mkdirSync(join(dir, 'pages'), { recursive: true })

			writeFileSync(
				join(dir, 'components/MetricBanner.vue'),
				[
					'<template>',
					'  <div class="metric-banner">{{ label }}</div>',
					'</template>',
					'',
					'<script setup lang="ts">',
					'defineProps<{ label: string }>()',
					'defineEmits<{ (e: "refresh"): void }>()',
					'</script>',
					'',
					'<style scoped lang="scss">',
					'.metric-banner { color: var(--primary-500); }',
					'</style>'
				].join('\n')
			)
			writeFileSync(
				join(dir, 'pages/dashboard.vue'),
				[
					'<template>',
					'  <MetricBanner label="Revenue" />',
					'</template>',
					'',
					'<script setup lang="ts">',
					'const ready = true',
					'</script>'
				].join('\n')
			)

			const compRes = await handleInspectProject({
				scope: 'components',
				target: 'MetricBanner',
				cwd: dir
			})
			expect(compRes.isError).toBeFalsy()
			const compText = compRes.content[0].text
			expect(compText).toContain('[components] components/MetricBanner.vue')
			expect(compText).toContain('sections: <template L1-L3> <script setup L5-L8> <style L10-L12>')

			const compJsonRes = await handleInspectProject({
				scope: 'components',
				target: 'dashboard.vue',
				format: 'json',
				cwd: dir
			})
			const compJson = JSON.parse(compJsonRes.content[0].text)
			expect(compJson.components[0]).toMatchObject({
				filePath: 'pages/dashboard.vue',
				templateRange: [1, 3],
				scriptRange: [5, 7],
				scriptIsSetup: true
			})

			const partialCompSlice = await handleInspectProject({
				scope: 'slice',
				target: 'Metric',
				cwd: dir
			})
			expect(partialCompSlice.isError).toBeFalsy()
			expect(partialCompSlice.content[0].text).toContain(
				'sections: <template L1-L3> <script setup L5-L8> <style L10-L12>'
			)

			const pageSlice = await handleInspectProject({
				scope: 'slice',
				target: 'pages/dashboard',
				cwd: dir
			})
			expect(pageSlice.isError).toBeFalsy()
			expect(pageSlice.content[0].text).toContain(
				'sections: <template L1-L3> <script setup L5-L7>'
			)
		})
	})

	describe('Security, redaction, and KATLUX_MCP_BUDGET compliance', () => {
		it('never leaks node_modules, symlinks into node_modules, secret-denylisted files, or archived tasks', async () => {
			const dir = makeWorkspace()
			mkdirSync(join(dir, 'node_modules/evil-pkg'), { recursive: true })
			mkdirSync(join(dir, 'todo/archive'), { recursive: true })
			mkdirSync(join(dir, 'docs'), { recursive: true })

			writeFileSync(
				join(dir, 'node_modules/evil-pkg/index.mjs'),
				'export const LEAK_MARKER = "SECRET_NODE_MODULES_TOKEN"'
			)
			symlinkSync(
				join(dir, 'node_modules/evil-pkg/index.mjs'),
				join(dir, 'docs/linked-pkg.mjs')
			)
			writeFileSync(join(dir, '.env'), 'API_SECRET=LEAK_MARKER_ENV_VALUE')
			writeFileSync(join(dir, '.env.local'), 'DB_PASS=LEAK_MARKER_ENV_LOCAL')
			writeFileSync(join(dir, 'credentials.json'), '{"token":"LEAK_MARKER_CREDS"}')
			writeFileSync(join(dir, 'private.pem'), '-----BEGIN PRIVATE KEY-----\nLEAK_MARKER_PEM\n-----END PRIVATE KEY-----')
			writeFileSync(join(dir, 'todo/archive/TASK-999-old.md'), '# Archived\nLEAK_MARKER_ARCHIVE\n')
			writeFileSync(join(dir, 'docs/safe.md'), '# Safe\nLEAK_MARKER_SAFE_DOC\n')

			const index = await getOrSyncWorkspaceIndex(dir)
			expect(index.files.has('docs/safe.md')).toBe(true)
			expect(index.files.has('docs/linked-pkg.mjs')).toBe(false)
			expect(index.files.has('.env')).toBe(false)
			expect(index.files.has('.env.local')).toBe(false)
			expect(index.files.has('credentials.json')).toBe(false)
			expect(index.files.has('private.pem')).toBe(false)
			expect(index.files.has('todo/archive/TASK-999-old.md')).toBe(false)
			expect(Array.from(index.files.keys()).some(p => p.includes('node_modules'))).toBe(false)

			const res = await handleInspectProject({
				scope: 'files',
				target: 'LEAK_MARKER',
				includeCode: true,
				cwd: dir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('docs/safe.md')
			expect(text).not.toContain('SECRET_NODE_MODULES_TOKEN')
			expect(text).not.toContain('LEAK_MARKER_ENV_VALUE')
			expect(text).not.toContain('LEAK_MARKER_ENV_LOCAL')
			expect(text).not.toContain('LEAK_MARKER_CREDS')
			expect(text).not.toContain('LEAK_MARKER_PEM')
			expect(text).not.toContain('LEAK_MARKER_ARCHIVE')
			expect(text).not.toContain('linked-pkg.mjs')
		})

		it('redacts sensitive tokens in indexed markdown/scripts/configs and enforces KATLUX_MCP_BUDGET caps', async () => {
			const dir = makeWorkspace()
			mkdirSync(join(dir, 'docs'), { recursive: true })
			mkdirSync(join(dir, 'bin'), { recursive: true })

			writeFileSync(
				join(dir, 'docs/deploy.md'),
				[
					'# Deployment Config',
					'DATABASE_URL="postgres://admin:SuperSecretPass99@db.example.com:5432/prod"',
					'Authorization: Bearer tok_live_secret_value_1234567890',
					'const apiKey = "super-sensitive-api-key-value-998877"',
					'DEPLOY_TARGET="production"'
				].join('\n')
			)
			for (let i = 0; i < 80; i++) {
				writeFileSync(
					join(dir, `bin/script-${String(i).padStart(2, '0')}.mjs`),
					`// BULK_BUDGET_PROBE command runner script entry number ${i} with descriptive payload\nexport const id = ${i}\n`
				)
			}

			const secretSearch = await handleInspectProject({
				scope: 'files',
				target: 'docs/deploy.md',
				includeCode: true,
				cwd: dir
			})
			expect(secretSearch.isError).toBeFalsy()
			const secretText = secretSearch.content[0].text
			expect(secretText).toContain('<redacted>')
			expect(secretText).not.toContain('SuperSecretPass99')
			expect(secretText).not.toContain('tok_live_secret_value_1234567890')
			expect(secretText).not.toContain('super-sensitive-api-key-value-998877')

			const directTextMatch = await handleInspectProject({
				scope: 'files',
				target: 'text:SuperSecretPass99',
				cwd: dir
			})
			expect(directTextMatch.content[0].text).toContain('No workspace files matched')

			process.env.KATLUX_MCP_BUDGET = 'compact'
			const compactRes = await handleInspectProject({
				scope: 'files',
				target: 'BULK_BUDGET_PROBE',
				limit: 80,
				cwd: dir
			})
			expect(compactRes.isError).toBeFalsy()
			expect(compactRes.content[0].text.length).toBeLessThanOrEqual(3500)
			expect(compactRes.content[0].text).toContain('truncated')
			expect(compactRes.content[0].text).toContain('offset=')

			process.env.KATLUX_MCP_BUDGET = 'max'
			const maxRes = await handleInspectProject({
				scope: 'files',
				target: 'BULK_BUDGET_PROBE',
				limit: 80,
				cwd: dir
			})
			expect(maxRes.isError).toBeFalsy()
			expect(maxRes.content[0].text.length).toBeGreaterThan(compactRes.content[0].text.length)
			expect(maxRes.content[0].text.length).toBeLessThanOrEqual(8100)
		})
	})
})
