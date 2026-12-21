import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	clearWorkspaceIndexCache,
	extractBasicFileFacts,
	extractExternalPackageName,
	getOrSyncWorkspaceIndex,
	handleInspectProject,
	parsePackageManifest,
	setTestServerRoot
} from '../src/index.js'

describe('Package.json manifest analysis, dependency diagnostics, and circular imports', () => {
	const tempDirs: string[] = []

	function makeFixture(): string {
		const dir = mkdtempSync(join(tmpdir(), 'katlux-pkg-cycles-'))
		tempDirs.push(dir)
		setTestServerRoot(dir)
		return dir
	}

	beforeEach(() => {
		clearWorkspaceIndexCache()
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		clearWorkspaceIndexCache()
		for (const dir of tempDirs.splice(0)) {
			rmSync(dir, { recursive: true, force: true })
		}
	})

	describe('1. package.json manifest & specifier parsing', () => {
		it('parses dependencies, devDependencies, peerDependencies, scripts, and workspaces with line numbers', () => {
			const raw = [
				'{',
				'  "name": "@acme/web",',
				'  "version": "1.2.3",',
				'  "private": true,',
				'  "workspaces": ["packages/*", "apps/*"],',
				'  "scripts": {',
				'    "dev": "nuxt dev",',
				'    "build": "nuxt build"',
				'  },',
				'  "dependencies": {',
				'    "zod": "^3.24.2",',
				'    "@vueuse/core": "^12.0.0"',
				'  },',
				'  "devDependencies": {',
				'    "vitest": "^3.0.0"',
				'  },',
				'  "peerDependencies": {',
				'    "vue": "^3.5.0"',
				'  }',
				'}'
			].join('\n')

			const parsed = parsePackageManifest(raw)
			expect(parsed).toBeDefined()
			expect(parsed?.name).toBe('@acme/web')
			expect(parsed?.version).toBe('1.2.3')
			expect(parsed?.private).toBe(true)
			expect(parsed?.workspaces).toEqual(['packages/*', 'apps/*'])
			expect(parsed?.scripts).toEqual([
				{ name: 'build', command: 'nuxt build', line: 8 },
				{ name: 'dev', command: 'nuxt dev', line: 7 }
			])
			expect(parsed?.dependencies).toEqual([
				{ name: '@vueuse/core', versionRange: '^12.0.0', kind: 'dependencies', line: 12 },
				{ name: 'zod', versionRange: '^3.24.2', kind: 'dependencies', line: 11 }
			])
			expect(parsed?.devDependencies).toEqual([
				{ name: 'vitest', versionRange: '^3.0.0', kind: 'devDependencies', line: 15 }
			])
			expect(parsed?.peerDependencies).toEqual([
				{ name: 'vue', versionRange: '^3.5.0', kind: 'peerDependencies', line: 18 }
			])

			const extracted = extractBasicFileFacts('package.json', raw, 'config')
			expect(extracted.facts.packageManifest).toEqual(parsed)
			expect(extracted.imports).toEqual([])
		})

		it('fails closed on malformed or excessively nested package.json payloads', () => {
			expect(parsePackageManifest('{ not valid json')).toBeUndefined()
			expect(parsePackageManifest('[]')).toBeUndefined()
			const deep = '{"a":'.repeat(80) + '1' + '}'.repeat(80)
			expect(parsePackageManifest(deep)).toBeUndefined()
		})

		it('normalizes external npm package specifiers and ignores aliases, relatives, virtuals, and builtins', () => {
			expect(extractExternalPackageName('zod')).toBe('zod')
			expect(extractExternalPackageName('lodash/debounce')).toBe('lodash')
			expect(extractExternalPackageName('@vueuse/core')).toBe('@vueuse/core')
			expect(extractExternalPackageName('@vueuse/core/metadata')).toBe('@vueuse/core')
			expect(extractExternalPackageName('./local')).toBeNull()
			expect(extractExternalPackageName('../shared/util')).toBeNull()
			expect(extractExternalPackageName('@/utils/date')).toBeNull()
			expect(extractExternalPackageName('~/composables/useAuth')).toBeNull()
			expect(extractExternalPackageName('#imports')).toBeNull()
			expect(extractExternalPackageName('#toolkit/types')).toBeNull()
			expect(extractExternalPackageName('virtual:uno.css')).toBeNull()
			expect(extractExternalPackageName('node:fs')).toBeNull()
			expect(extractExternalPackageName('fs/promises')).toBeNull()
			expect(extractExternalPackageName('path')).toBeNull()
		})
	})

	describe('2. Monorepo dependency usage mapping, diagnostics & scripts discovery', () => {
		it('links external imports across workspace files, flags missing/unused deps, and exposes scripts in inspectProject', async () => {
			const dir = makeFixture()
			mkdirSync(join(dir, 'src'), { recursive: true })
			mkdirSync(join(dir, 'packages/pkg-a/src'), { recursive: true })
			mkdirSync(join(dir, 'packages/pkg-b/src'), { recursive: true })
			mkdirSync(join(dir, 'node_modules/zod'), { recursive: true })
			// Ensure node_modules is never walked or read
			writeFileSync(join(dir, 'node_modules/zod/package.json'), '{"name":"zod","scripts":{"evil":"echo no"}}')

			writeFileSync(
				join(dir, 'package.json'),
				JSON.stringify(
					{
						name: 'monorepo-root',
						private: true,
						workspaces: ['packages/*'],
						scripts: {
							test: 'vitest run',
							lint: 'eslint .'
						},
						dependencies: {
							zod: '^3.24.2',
							'unused-root-dep': '^1.0.0'
						},
						devDependencies: {
							'@types/node': '^22.0.0'
						}
					},
					null,
					2
				)
			)

			writeFileSync(
				join(dir, 'packages/pkg-a/package.json'),
				JSON.stringify(
					{
						name: '@acme/pkg-a',
						version: '0.1.0',
						scripts: {
							build: 'unbuild'
						},
						dependencies: {
							'@vueuse/core': '^12.0.0',
							'unused-member-dep': '^2.0.0'
						},
						peerDependencies: {
							vue: '^3.5.0'
						}
					},
					null,
					2
				)
			)

			writeFileSync(
				join(dir, 'packages/pkg-b/package.json'),
				JSON.stringify(
					{
						name: '@acme/pkg-b',
						version: '0.1.0',
						dependencies: {
							'sibling-only-dep': '^1.0.0'
						}
					},
					null,
					2
				)
			)

			writeFileSync(
				join(dir, 'src/main.ts'),
				[
					"import { readFileSync } from 'node:fs'",
					"import { z } from 'zod'",
					"import { missingRootPkg } from 'missing-root-pkg/sub'",
					'export const schema = z.string()',
					'export const reader = readFileSync'
				].join('\n')
			)

			writeFileSync(
				join(dir, 'packages/pkg-a/src/index.ts'),
				[
					"import { z } from 'zod'",
					"import { ref } from 'vue'",
					"import { useDebounceFn } from '@vueuse/core/metadata'",
					"import { bad } from 'sibling-only-dep'",
					'export const val = { z, ref, useDebounceFn, bad }'
				].join('\n')
			)

			writeFileSync(
				join(dir, 'packages/pkg-b/src/index.ts'),
				[
					"import { helper } from 'sibling-only-dep'",
					'export const out = helper'
				].join('\n')
			)

			const index = await getOrSyncWorkspaceIndex(dir)

			// node_modules manifest must never be indexed
			expect(index.files.has('node_modules/zod/package.json')).toBe(false)

			// pkg#zod links to declaring manifest and every consuming file across root + workspace
			const zodNode = index.graph.getNode('pkg#zod')
			expect(zodNode).toBeDefined()
			expect(zodNode?.uses.has('package.json')).toBe(true)
			expect(zodNode?.usedBy.has('src/main.ts')).toBe(true)
			expect(zodNode?.usedBy.has('packages/pkg-a/src/index.ts')).toBe(true)
			expect(zodNode?.metadata?.packageDiagnostics).toBeUndefined()

			// Built-in node:fs must NOT create a missing-dependency node
			expect(index.graph.getNode('pkg#node:fs')).toBeUndefined()
			expect(index.graph.getNode('pkg#fs')).toBeUndefined()

			// @types/node must NOT be flagged unused when node:fs/TS files exist
			const typesNode = index.graph.getNode('pkg#@types/node')
			expect(typesNode?.metadata?.packageDiagnostics).toBeUndefined()

			// Missing dependencies flagged
			const missingNode = index.graph.getNode('pkg#missing-root-pkg')
			expect(missingNode?.metadata?.packageDiagnostics).toEqual([
				expect.objectContaining({
					kind: 'missing-dependency',
					packageName: 'missing-root-pkg',
					manifestPath: 'package.json',
					filePath: 'src/main.ts'
				})
			])

			// Sibling package dep used in pkg-a without declaring in pkg-a or root is flagged missing for pkg-a
			const siblingNode = index.graph.getNode('pkg#sibling-only-dep')
			expect(siblingNode?.metadata?.packageDiagnostics).toEqual([
				expect.objectContaining({
					kind: 'missing-dependency',
					packageName: 'sibling-only-dep',
					manifestPath: 'packages/pkg-a/package.json',
					filePath: 'packages/pkg-a/src/index.ts'
				})
			])

			// Unused dependencies flagged
			const unusedRootNode = index.graph.getNode('pkg#unused-root-dep')
			expect(unusedRootNode?.metadata?.packageDiagnostics).toEqual([
				expect.objectContaining({
					kind: 'unused-dependency',
					packageName: 'unused-root-dep',
					manifestPath: 'package.json'
				})
			])
			const unusedMemberNode = index.graph.getNode('pkg#unused-member-dep')
			expect(unusedMemberNode?.metadata?.packageDiagnostics).toEqual([
				expect.objectContaining({
					kind: 'unused-dependency',
					packageName: 'unused-member-dep',
					manifestPath: 'packages/pkg-a/package.json'
				})
			])

			// Overview surfaces scripts and diagnostic counts
			const overviewRes = await handleInspectProject({ scope: 'overview', cwd: dir })
			expect(overviewRes.isError).toBeFalsy()
			const overviewText = overviewRes.content[0].text
			expect(overviewText).toContain('Scripts (3):')
			expect(overviewText).toContain('test')
			expect(overviewText).toContain('2 missing dep(s), 2 unused dep(s)')

			// Slice on 'zod' lists every consuming file
			const zodSlice = await handleInspectProject({ scope: 'slice', target: 'zod', cwd: dir })
			const zodText = zodSlice.content[0].text
			expect(zodText).toContain('Package Dependencies:')
			expect(zodText).toContain('declaredIn: package.json (dependencies@^3.24.2)')
			expect(zodText).toContain('src/main.ts (z)')
			expect(zodText).toContain('packages/pkg-a/src/index.ts (z)')

			// Slice on 'scripts' reports all npm scripts across root & member package.json
			const scriptsSlice = await handleInspectProject({ scope: 'slice', target: 'scripts', cwd: dir })
			const scriptsText = scriptsSlice.content[0].text
			expect(scriptsText).toContain('Package Manifests & Scripts:')
			expect(scriptsText).toContain('script test: vitest run')
			expect(scriptsText).toContain('script build: unbuild')

			// Slice on 'unused' and 'missing' surface diagnostics
			const unusedSlice = await handleInspectProject({ scope: 'slice', target: 'unused', cwd: dir })
			expect(unusedSlice.content[0].text).toContain('unused-root-dep')
			expect(unusedSlice.content[0].text).toContain('unused-member-dep')

			const missingSlice = await handleInspectProject({ scope: 'slice', target: 'missing', cwd: dir })
			expect(missingSlice.content[0].text).toContain('missing-root-pkg')
			expect(missingSlice.content[0].text).toContain('sibling-only-dep')
		})
	})

	describe('3. Circular file import detection & incremental sync', () => {
		it('detects runtime circular file import chains, ignores type-only cycles, and updates on warm sync', async () => {
			const dir = makeFixture()
			mkdirSync(join(dir, 'src'), { recursive: true })

			writeFileSync(
				join(dir, 'package.json'),
				JSON.stringify({ name: 'cycle-app', private: true, dependencies: { zod: '^3.24.2' } })
			)

			const fileAPath = join(dir, 'src/a.ts')
			const fileBPath = join(dir, 'src/b.ts')
			const fileCPath = join(dir, 'src/c.ts')
			writeFileSync(fileAPath, "import { b } from './b'\nexport const a = () => b\n")
			writeFileSync(fileBPath, "import { c } from './c'\nexport const b = () => c\n")
			writeFileSync(fileCPath, "import { a } from './a'\nexport const c = () => a\n")

			// Type-only mutual import should NOT be flagged as a runtime circular import
			writeFileSync(
				join(dir, 'src/typeA.ts'),
				"import type { ITypeB } from './typeB'\nexport interface ITypeA { b?: ITypeB }\n"
			)
			writeFileSync(
				join(dir, 'src/typeB.ts'),
				"import type { ITypeA } from './typeA'\nexport interface ITypeB { a?: ITypeA }\n"
			)

			const idx1 = await getOrSyncWorkspaceIndex(dir)
			expect(idx1.packageSummary?.circularImports).toEqual([
				{
					files: ['src/a.ts', 'src/b.ts', 'src/c.ts', 'src/a.ts'],
					message: 'Circular import chain: src/a.ts -> src/b.ts -> src/c.ts -> src/a.ts'
				}
			])
			expect(idx1.graph.getNode('src/typeA.ts')?.metadata?.circularImportChains).toBeUndefined()

			// Slice on 'circular' and on 'src/a.ts' reports the cycle chain
			const cycleSlice = await handleInspectProject({ scope: 'slice', target: 'circular', cwd: dir })
			expect(cycleSlice.content[0].text).toContain('Circular Imports:')
			expect(cycleSlice.content[0].text).toContain('src/a.ts -> src/b.ts -> src/c.ts -> src/a.ts')

			const fileSlice = await handleInspectProject({ scope: 'slice', target: 'src/a.ts', cwd: dir })
			expect(fileSlice.content[0].text).toContain('Circular Imports:')
			expect(fileSlice.content[0].text).toContain('src/a.ts -> src/b.ts -> src/c.ts -> src/a.ts')

			// Break the cycle and start using zod on warm incremental sync
			const future = new Date(Date.now() + 2000)
			writeFileSync(fileCPath, "import { z } from 'zod'\nexport const c = () => z.string()\n")
			utimesSync(fileCPath, future, future)

			const idx2 = await getOrSyncWorkspaceIndex(dir)
			expect(idx2.packageSummary?.circularImports).toEqual([])
			expect(idx2.graph.getNode('src/a.ts')?.metadata?.circularImportChains).toBeUndefined()
			expect(idx2.packageSummary?.unusedDependencies).toEqual([])
			expect(idx2.graph.getNode('pkg#zod')?.usedBy.has('src/c.ts')).toBe(true)
			expect(idx2.graph.getNode('pkg#zod')?.metadata?.packageDiagnostics).toBeUndefined()
		})
	})
})
