import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, unlinkSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	GitIgnoreMatcher,
	isInspectableSourceFile,
	walkProjectWorkspace,
	resolveExternalTypeDeclaration,
	parseTypeDeclarationFromDts,
	getOrSyncWorkspaceIndex,
	clearWorkspaceIndexCache,
	schedulePrewarm
} from '../src/introspection/index.js'
import { setTestServerRoot } from '../src/index.js'

describe('Introspection Scanner & RAM Cache (TASK-057-1)', () => {
	let tempProject: string

	beforeEach(() => {
		tempProject = mkdtempSync(join(tmpdir(), 'katlux-introspect-'))
		setTestServerRoot(tempProject)
		// Setup minimal inspectable Nuxt / Vue project structure
		writeFileSync(join(tempProject, 'nuxt.config.ts'), 'export default {}')
		writeFileSync(
			join(tempProject, 'package.json'),
			JSON.stringify({
				name: 'fixture-project',
				dependencies: {
					vue: '^3.5.0',
					nuxt: '^3.15.0',
					'@katlux/toolkit': '^0.1.0'
				}
			})
		)
	})

	afterEach(() => {
		clearWorkspaceIndexCache()
		if (existsSync(tempProject)) {
			rmSync(tempProject, { recursive: true, force: true })
		}
	})

	describe('GitIgnoreMatcher', () => {
		it('handles globs, directory-only patterns, and negations', () => {
			const matcher = new GitIgnoreMatcher()
			matcher.addGitIgnore(`
				# Comments should be ignored
				*.log
				!important.log
				temp/
				/root-only.txt
			`)

			expect(matcher.isIgnored('error.log', false)).toBe(true)
			expect(matcher.isIgnored('nested/error.log', false)).toBe(true)
			expect(matcher.isIgnored('important.log', false)).toBe(false)
			expect(matcher.isIgnored('temp', true)).toBe(true)
			expect(matcher.isIgnored('temp', false)).toBe(false) // directory-only pattern
			expect(matcher.isIgnored('root-only.txt', false)).toBe(true)
			expect(matcher.isIgnored('sub/root-only.txt', false)).toBe(false)
		})
	})

	describe('isInspectableSourceFile', () => {
		it('accepts project source files and categorizes kinds', () => {
			expect(isInspectableSourceFile('pages/index.vue').inspectable).toBe(true)
			expect(isInspectableSourceFile('pages/index.vue').kind).toBe('vue-page')

			expect(isInspectableSourceFile('components/Header.vue').inspectable).toBe(true)
			expect(isInspectableSourceFile('components/Header.vue').kind).toBe('vue-component')

			expect(isInspectableSourceFile('server/api/orders.post.ts').inspectable).toBe(true)
			expect(isInspectableSourceFile('server/api/orders.post.ts').kind).toBe('server-route')

			expect(isInspectableSourceFile('composables/useOrders.ts').inspectable).toBe(true)
			expect(isInspectableSourceFile('composables/useOrders.ts').kind).toBe('composable')

			expect(isInspectableSourceFile('schema.sql').inspectable).toBe(true)
			expect(isInspectableSourceFile('schema.sql').kind).toBe('sql')

			expect(isInspectableSourceFile('schema.prisma').inspectable).toBe(true)
			expect(isInspectableSourceFile('schema.prisma').kind).toBe('prisma')

			expect(isInspectableSourceFile('todo/tasks/TASK-001.md').inspectable).toBe(true)
			expect(isInspectableSourceFile('todo/tasks/TASK-001.md').kind).toBe('todo')

			// Test files are inspectable with explicit 'test' kind
			expect(isInspectableSourceFile('components/KDatatable.spec.ts')).toMatchObject({ inspectable: true, kind: 'test' })
			expect(isInspectableSourceFile('utils/format.test.js')).toMatchObject({ inspectable: true, kind: 'test' })
			expect(isInspectableSourceFile('__tests__/orderFlow.ts')).toMatchObject({ inspectable: true, kind: 'test' })
			expect(isInspectableSourceFile('tests/helpers/MockCard.vue')).toMatchObject({ inspectable: true, kind: 'test' })
		})

		it('rejects lockfiles, sourcemaps, general docs, archived specs, and secret denylist files', () => {
			expect(isInspectableSourceFile('todo/archive/TASK-001.md').inspectable).toBe(false)
			expect(isInspectableSourceFile('README.md').inspectable).toBe(false)
			expect(isInspectableSourceFile('package-lock.json').inspectable).toBe(false)
			expect(isInspectableSourceFile('pnpm-lock.yaml').inspectable).toBe(false)
			expect(isInspectableSourceFile('yarn.lock').inspectable).toBe(false)
			expect(isInspectableSourceFile('bundle.js.map').inspectable).toBe(false)
			expect(isInspectableSourceFile('README.md').inspectable).toBe(false)
			expect(isInspectableSourceFile('.env').inspectable).toBe(false)
			expect(isInspectableSourceFile('credentials.json').inspectable).toBe(false)
		})
	})

	describe('walkProjectWorkspace', () => {
		it('never walks node_modules, .nuxt, dist or .git directories', async () => {
			// Create excluded folders
			const nodeModules = join(tempProject, 'node_modules', 'foo')
			mkdirSync(nodeModules, { recursive: true })
			writeFileSync(join(nodeModules, 'index.ts'), 'export const foo = 1')

			const dotNuxt = join(tempProject, '.nuxt')
			mkdirSync(dotNuxt, { recursive: true })
			writeFileSync(join(dotNuxt, 'app.vue'), '<template></template>')

			const pagesDir = join(tempProject, 'pages')
			mkdirSync(pagesDir, { recursive: true })
			writeFileSync(join(pagesDir, 'index.vue'), '<template><div>Hello</div></template>')

			const visitedFiles: string[] = []
			const result = await walkProjectWorkspace(tempProject, (relPath) => {
				visitedFiles.push(relPath)
			})

			expect(visitedFiles).toContain('pages/index.vue')
			expect(visitedFiles).toContain('nuxt.config.ts')
			expect(visitedFiles).toContain('package.json')

			// Verify node_modules and .nuxt were completely excluded
			expect(visitedFiles.some((f) => f.includes('node_modules'))).toBe(false)
			expect(visitedFiles.some((f) => f.includes('.nuxt'))).toBe(false)
			expect(result.totalWalked).toBe(3)
		})

		it('skips gitignored files and tracks skipped stats', async () => {
			writeFileSync(join(tempProject, '.gitignore'), 'ignored-dir/\n*.secret.ts\n')

			const ignoredDir = join(tempProject, 'ignored-dir')
			mkdirSync(ignoredDir, { recursive: true })
			writeFileSync(join(ignoredDir, 'sub.ts'), 'export const a = 1')

			writeFileSync(join(tempProject, 'test.secret.ts'), 'export const b = 2')
			writeFileSync(join(tempProject, 'valid.ts'), 'export const c = 3')

			const visitedFiles: string[] = []
			const result = await walkProjectWorkspace(tempProject, (relPath) => {
				visitedFiles.push(relPath)
			})

			expect(visitedFiles).toContain('valid.ts')
			expect(visitedFiles).not.toContain('test.secret.ts')
			expect(visitedFiles.some((f) => f.includes('ignored-dir'))).toBe(false)
			expect(result.skipped.gitignore).toBeGreaterThanOrEqual(2)
			expect(result.truncated).toBe(false)
			expect(result.truncationReason).toBeUndefined()
		})

		it('terminates cleanly and sets truncated=true when maxFiles cap is reached (DEBT-038)', async () => {
			const manyDir = join(tempProject, 'many')
			mkdirSync(manyDir, { recursive: true })
			for (let i = 0; i < 6; i++) {
				writeFileSync(join(manyDir, `file-${i}.ts`), `export const v${i} = ${i}`)
			}

			const visitedFiles: string[] = []
			const result = await walkProjectWorkspace(
				tempProject,
				(relPath) => {
					visitedFiles.push(relPath)
				},
				{ maxFiles: 3 }
			)

			expect(result.truncated).toBe(true)
			expect(result.truncationReason).toBe('maxFiles')
			expect(result.totalWalked).toBe(3)
			expect(visitedFiles.length).toBe(3)
		})

		it('terminates cleanly and sets truncated=true when timeoutMs budget expires (DEBT-038)', async () => {
			writeFileSync(join(tempProject, 'a.ts'), 'export const a = 1')
			writeFileSync(join(tempProject, 'b.ts'), 'export const b = 2')

			const result = await walkProjectWorkspace(
				tempProject,
				() => {},
				{ timeoutMs: 0 }
			)

			expect(result.truncated).toBe(true)
			expect(result.truncationReason).toBe('timeout')
			expect(result.totalWalked).toBe(0)
		})
	})

	describe('Strictly RAM-Only Index & Delta Sync', () => {
		it('performs cold scan and produces bidirectional graph in memory with zero disk writes', async () => {
			mkdirSync(join(tempProject, 'pages'), { recursive: true })
			mkdirSync(join(tempProject, 'composables'), { recursive: true })

			writeFileSync(
				join(tempProject, 'composables/useUsers.ts'),
				`
				import { CAPIFlatServerDataProvider } from '@katlux/providers'
				export const usersProvider = new CAPIFlatServerDataProvider({ apiUrl: '/api/users' })
				`
			)

			writeFileSync(
				join(tempProject, 'pages/users.vue'),
				`
				<template>
					<KDatatable :provider="usersProvider" />
				</template>
				<script setup>
				import { usersProvider } from '../composables/useUsers'
				// TASK-057 reference
				</script>
				`
			)

			const index = await getOrSyncWorkspaceIndex(tempProject)

			expect(index.root).toBe(tempProject)
			expect(index.files.size).toBeGreaterThanOrEqual(4) // nuxt.config, package.json, useUsers, users.vue
			expect(index.stats.filesIndexed).toBe(index.files.size)
			expect(index.stats.cached).toBe(0)
			expect(index.stats.reparsed).toBe(index.files.size)
			expect(index.stats.deleted).toBe(0)
			expect(index.stats.coldMs).toBeGreaterThanOrEqual(0)
			expect(index.stats.memory.filesBytes).toBeGreaterThan(0)
			expect(index.stats.memory.graphBytes).toBeGreaterThan(0)

			// Verify bidirectional graph connections
			const pageNode = index.graph.getNode('pages/users.vue')
			expect(pageNode).toBeDefined()
			expect(pageNode?.uses.has('component#KDatatable')).toBe(true)
			expect(pageNode?.uses.has('composables/useUsers.ts')).toBe(true)
			expect(pageNode?.uses.has('todo#TASK-057')).toBe(true)

			const compNode = index.graph.getNode('component#KDatatable')
			expect(compNode).toBeDefined()
			expect(compNode?.usedBy.has('pages/users.vue')).toBe(true)

			const composableNode = index.graph.getNode('composables/useUsers.ts')
			expect(composableNode).toBeDefined()
			expect(composableNode?.usedBy.has('pages/users.vue')).toBe(true)

			// Verify NO cache files written to disk
			expect(existsSync(join(tempProject, '.cache'))).toBe(false)
			expect(existsSync(join(tempProject, '.nuxt'))).toBe(false)
		})

		it('delta sync hits 100% cache when files are unchanged', async () => {
			mkdirSync(join(tempProject, 'pages'), { recursive: true })
			writeFileSync(join(tempProject, 'pages/index.vue'), '<template><div>Home</div></template>')

			// 1. Initial Cold Scan
			const coldIndex = await getOrSyncWorkspaceIndex(tempProject)
			const fileCount = coldIndex.files.size

			// 2. Immediate Warm Delta Sync without file modifications
			const warmIndex = await getOrSyncWorkspaceIndex(tempProject)

			expect(warmIndex.stats.syncCount).toBe(2)
			expect(warmIndex.stats.cached).toBe(fileCount)
			expect(warmIndex.stats.reparsed).toBe(0)
			expect(warmIndex.stats.deleted).toBe(0)
			expect(warmIndex.stats.warmMs).toBeLessThan(100)
		})

		it('delta sync reparses only modified files and updates graph', async () => {
			mkdirSync(join(tempProject, 'pages'), { recursive: true })
			const pageFile = join(tempProject, 'pages/index.vue')
			writeFileSync(pageFile, '<template><div>V1</div></template>')

			await getOrSyncWorkspaceIndex(tempProject)

			// Modify file content & update mtime
			writeFileSync(pageFile, '<template><KModal><div>V2</div></KModal></template>')

			const warmIndex = await getOrSyncWorkspaceIndex(tempProject)

			expect(warmIndex.stats.reparsed).toBe(1)
			expect(warmIndex.stats.deleted).toBe(0)

			// Verify graph updated with new KModal generic component node
			const kModalNode = warmIndex.graph.getNode('component#KModal')
			expect(kModalNode).toBeDefined()
			expect(kModalNode?.usedBy.has('pages/index.vue')).toBe(true)
		})

		it('delta sync evicts deleted files and rebuilds graph', async () => {
			mkdirSync(join(tempProject, 'pages'), { recursive: true })
			const tempFile = join(tempProject, 'pages/temp.vue')
			writeFileSync(tempFile, '<template><KButton /></template>')

			await getOrSyncWorkspaceIndex(tempProject)

			// Delete file
			unlinkSync(tempFile)

			const warmIndex = await getOrSyncWorkspaceIndex(tempProject)

			expect(warmIndex.stats.deleted).toBe(1)
			expect(warmIndex.files.has('pages/temp.vue')).toBe(false)
		})
	})

	describe('resolveExternalTypeDeclaration', () => {
		it('extracts interface declaration, fields, methods, and @deprecated JSDoc from node_modules .d.ts', () => {
			// Mock external package in node_modules
			const pkgDir = join(tempProject, 'node_modules', '@example', 'types')
			mkdirSync(pkgDir, { recursive: true })

			writeFileSync(
				join(pkgDir, 'package.json'),
				JSON.stringify({
					name: '@example/types',
					version: '1.0.0',
					types: './index.d.ts'
				})
			)

			writeFileSync(
				join(pkgDir, 'index.d.ts'),
				`
				/**
				 * User account details.
				 * @deprecated Use IUserProfile instead
				 */
				export interface IUserAccount {
					id: string;
					/** @deprecated Use primaryEmail */
					email?: string;
					primaryEmail: string;
					getDisplayName(): string;
				}
				`
			)

			const decl = resolveExternalTypeDeclaration(tempProject, '@example/types', 'IUserAccount')

			expect(decl).not.toBeNull()
			expect(decl?.packageName).toBe('@example/types')
			expect(decl?.symbolName).toBe('IUserAccount')
			expect(decl?.kind).toBe('interface')
			expect(decl?.deprecated).toBe('Use IUserProfile instead')

			const emailField = decl?.fields.find((f) => f.name === 'email')
			expect(emailField).toBeDefined()
			expect(emailField?.optional).toBe(true)
			expect(emailField?.deprecated).toBe('Use primaryEmail')

			const primaryEmailField = decl?.fields.find((f) => f.name === 'primaryEmail')
			expect(primaryEmailField).toBeDefined()
			expect(primaryEmailField?.deprecated).toBeUndefined()

			const getDisplayNameMethod = decl?.methods?.find((m) => m.name === 'getDisplayName')
			expect(getDisplayNameMethod).toBeDefined()
		})

		it('safely handles malicious regex/ReDoS symbol names without syntax errors or backtracking (BUG-077)', () => {
			const largeDts = `
				export interface ${'a'.repeat(5000)} {
					id: string;
				}
				/** @deprecated Use NewConfig instead */
				export interface $SpecialConfig {
					enabled: boolean;
				}
			`

			const start = performance.now()
			expect(() => parseTypeDeclarationFromDts('@example/types', '([a-zA-Z]+)*$', 'index.d.ts', largeDts)).not.toThrow()
			expect(parseTypeDeclarationFromDts('@example/types', '([a-zA-Z]+)*$', 'index.d.ts', largeDts)).toBeNull()
			expect(parseTypeDeclarationFromDts('@example/types', '(a+)+$', 'index.d.ts', largeDts)).toBeNull()
			const elapsed = performance.now() - start
			expect(elapsed).toBeLessThan(100)

			// Adjacent positive: valid identifier containing $ resolves cleanly
			const validDecl = parseTypeDeclarationFromDts('@example/types', '$SpecialConfig', 'index.d.ts', largeDts)
			expect(validDecl).not.toBeNull()
			expect(validDecl?.symbolName).toBe('$SpecialConfig')
			expect(validDecl?.deprecated).toBe('Use NewConfig instead')
		})
	})

	describe('schedulePrewarm', () => {
		it('safely schedules background prewarm without blocking event loop', async () => {
			schedulePrewarm(tempProject)

			// Allow setImmediate loop to trigger
			await new Promise((r) => setTimeout(r, 60))

			const index = await getOrSyncWorkspaceIndex(tempProject)
			expect(index.stats.prewarmedAt).toBeDefined()
		})

		it('silently ignores non-inspectable directories without throwing', () => {
			expect(() => schedulePrewarm('/invalid/path/that/does/not/exist')).not.toThrow()
		})
	})
})

