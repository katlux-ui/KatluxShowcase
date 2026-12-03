import { describe, it, expect, vi, afterEach } from 'vitest'
import { allowExpectedWarnings } from '../setup'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {
	isPrereleaseVersion,
	snapshotPackageJsons,
	prepareAndPrebuild,
	executeReleasePlan,
	parseConventionalCommit,
	generateChangelogSection,
	validateChangelog,
	syncChangelog,
	syncReadmeVersions
} from '../../publish.mjs'

describe('Release Tooling — Cascade Abort, Changelog & README Sync (publish.mjs)', () => {
	describe('isPrereleaseVersion', () => {
		it('identifies prerelease identifiers and excludes stable semver strings', () => {
			expect(isPrereleaseVersion('0.1.1-alpha.146')).toBe(true)
			expect(isPrereleaseVersion('0.1.0-beta.0')).toBe(true)
			expect(isPrereleaseVersion('1.0.0-rc.1')).toBe(true)
			expect(isPrereleaseVersion('0.1.1')).toBe(false)
			expect(isPrereleaseVersion('1.2.3')).toBe(false)
			expect(isPrereleaseVersion('1.2.3+build.1')).toBe(false)
		})
	})

	describe('BUG-078: Pre-build Version Bump Ordering & Cascade Abort', () => {
		let tempDir: string

		const createMockMonorepo = () => {
			tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'katlux-publish-bug078-'))
			const mkPkg = (folder: string, pkgData: Record<string, unknown>) => {
				const dir = path.join(tempDir, folder)
				fs.mkdirSync(dir, { recursive: true })
				const jsonPath = path.join(dir, 'package.json')
				fs.writeFileSync(jsonPath, JSON.stringify(pkgData, null, '\t') + '\n', 'utf-8')
				return {
					folder,
					dir,
					jsonPath,
					name: pkgData.name as string,
					version: pkgData.version as string
				}
			}

			const providers = mkPkg('katlux-providers', {
				name: '@katlux/providers',
				version: '0.1.1-alpha.133'
			})
			const toolkit = mkPkg('katlux-toolkit', {
				name: '@katlux/toolkit',
				version: '0.1.1-alpha.145',
				dependencies: { '@katlux/providers': '^0.1.1-alpha.133' }
			})
			const presetModern = mkPkg('katlux-preset-modern', {
				name: '@katlux/preset-modern',
				version: '0.1.1-alpha.119',
				dependencies: { '@katlux/toolkit': '^0.1.1-alpha.145' }
			})
			const blockEcommerce = mkPkg('katlux-block-ecommerce', {
				name: '@katlux/block-ecommerce',
				version: '0.1.1-alpha.119',
				dependencies: {
					'@katlux/providers': '^0.1.1-alpha.133',
					'@katlux/toolkit': '^0.1.1-alpha.145'
				}
			})
			const mcp = mkPkg('katlux-mcp', {
				name: '@katlux/mcp',
				version: '0.1.0-alpha.24'
			})

			return { providers, toolkit, presetModern, blockEcommerce, mcp }
		}

		afterEach(() => {
			if (tempDir && fs.existsSync(tempDir)) {
				fs.rmSync(tempDir, { recursive: true, force: true })
			}
		})

		it('bumps package.json versions and dependencies BEFORE prebuild so dist/module.json embeds the new target version', () => {
			const { providers, toolkit, presetModern, blockEcommerce, mcp } = createMockMonorepo()
			const pkgs = [providers, toolkit, presetModern, blockEcommerce, mcp]
			const snapshots = snapshotPackageJsons(pkgs)

			const releasePlan = [
				{ ...providers, currentVersion: providers.version, targetVersion: '0.1.1-alpha.134', targetChannel: 'alpha' },
				{ ...toolkit, currentVersion: toolkit.version, targetVersion: '0.1.1-alpha.146', targetChannel: 'alpha' },
				{ ...presetModern, currentVersion: presetModern.version, targetVersion: '0.1.1-alpha.120', targetChannel: 'alpha' },
				{ ...blockEcommerce, currentVersion: blockEcommerce.version, targetVersion: '0.1.1-alpha.120', targetChannel: 'alpha' },
				{ ...mcp, currentVersion: mcp.version, targetVersion: '0.1.0-alpha.25', targetChannel: 'alpha' }
			]

			// Simulate @nuxt/module-builder reading package.json during npm run build to generate dist/module.json
			const execMock = vi.fn().mockImplementation((cmd: string, opts: { cwd: string }) => {
				if (cmd === 'npm run build') {
					const builtPkgJson = JSON.parse(fs.readFileSync(path.join(opts.cwd, 'package.json'), 'utf-8'))
					const distDir = path.join(opts.cwd, 'dist')
					fs.mkdirSync(distDir, { recursive: true })
					fs.writeFileSync(
						path.join(distDir, 'module.json'),
						JSON.stringify({ name: builtPkgJson.name, version: builtPkgJson.version }, null, 2)
					)
				}
			})

			prepareAndPrebuild(releasePlan, snapshots, { isDryRun: false, execFn: execMock as any })

			const toolkitModuleJson = JSON.parse(fs.readFileSync(path.join(toolkit.dir, 'dist', 'module.json'), 'utf-8'))
			expect(toolkitModuleJson.version).toBe('0.1.1-alpha.146')

			const presetModuleJson = JSON.parse(fs.readFileSync(path.join(presetModern.dir, 'dist', 'module.json'), 'utf-8'))
			expect(presetModuleJson.version).toBe('0.1.1-alpha.120')

			const updatedToolkitPkg = JSON.parse(fs.readFileSync(toolkit.jsonPath, 'utf-8'))
			expect(updatedToolkitPkg.dependencies['@katlux/providers']).toBe('^0.1.1-alpha.134')
			expect(updatedToolkitPkg.katlux.mcpVersion).toBe('0.1.0-alpha.25')
		})

		it('restores all package.json snapshots if prebuild fails', () => {
			const { providers, toolkit, presetModern } = createMockMonorepo()
			const pkgs = [providers, toolkit, presetModern]
			const snapshots = snapshotPackageJsons(pkgs)

			const releasePlan = [
				{ ...providers, currentVersion: providers.version, targetVersion: '0.1.1-alpha.134', targetChannel: 'alpha' },
				{ ...toolkit, currentVersion: toolkit.version, targetVersion: '0.1.1-alpha.146', targetChannel: 'alpha' },
				{ ...presetModern, currentVersion: presetModern.version, targetVersion: '0.1.1-alpha.120', targetChannel: 'alpha' }
			]

			const execMock = vi.fn().mockImplementation((_cmd: string, opts: { cwd: string }) => {
				if (opts.cwd === toolkit.dir) {
					throw new Error('nuxt-module-build failed')
				}
			})

			allowExpectedWarnings(() => {
				expect(() => prepareAndPrebuild(releasePlan, snapshots, { isDryRun: false, execFn: execMock as any })).toThrow(
					'nuxt-module-build failed'
				)
			})

			expect(JSON.parse(fs.readFileSync(providers.jsonPath, 'utf-8')).version).toBe('0.1.1-alpha.133')
			expect(JSON.parse(fs.readFileSync(toolkit.jsonPath, 'utf-8')).version).toBe('0.1.1-alpha.145')
			expect(JSON.parse(fs.readFileSync(presetModern.jsonPath, 'utf-8')).version).toBe('0.1.1-alpha.119')
		})

		it('cascade-aborts downstream dependent packages when @katlux/toolkit is skipped', async () => {
			const { providers, toolkit, presetModern, blockEcommerce, mcp } = createMockMonorepo()
			const pkgs = [providers, toolkit, presetModern, blockEcommerce, mcp]
			const snapshots = snapshotPackageJsons(pkgs)

			const releasePlan = [
				{ ...providers, currentVersion: providers.version, targetVersion: '0.1.1-alpha.134', targetChannel: 'alpha' },
				{ ...toolkit, currentVersion: toolkit.version, targetVersion: '0.1.1-alpha.146', targetChannel: 'alpha' },
				{ ...presetModern, currentVersion: presetModern.version, targetVersion: '0.1.1-alpha.120', targetChannel: 'alpha' },
				{ ...blockEcommerce, currentVersion: blockEcommerce.version, targetVersion: '0.1.1-alpha.120', targetChannel: 'alpha' },
				{ ...mcp, currentVersion: mcp.version, targetVersion: '0.1.0-alpha.25', targetChannel: 'alpha' }
			]

			const publishedDirs: string[] = []
			const execMock = vi.fn().mockImplementation((cmd: string, opts: { cwd: string }) => {
				if (cmd.startsWith('npm publish')) {
					if (opts.cwd === toolkit.dir) {
						throw new Error('EOTP')
					}
					publishedDirs.push(opts.cwd)
				}
			})

			const askMock = vi.fn().mockResolvedValue('s')

			const outcome = await allowExpectedWarnings(() =>
				executeReleasePlan(releasePlan, snapshots, {
					isDryRun: false,
					execFn: execMock as any,
					askFn: askMock
				})
			)

			expect(outcome.aborted).toBe(true)
			expect(outcome.results.find(r => r.name === '@katlux/providers')?.status).toBe('published')
			expect(outcome.results.find(r => r.name === '@katlux/toolkit')?.status).toBe('skipped')
			expect(outcome.results.find(r => r.name === '@katlux/preset-modern')?.status).toBe('reverted')
			expect(outcome.results.find(r => r.name === '@katlux/block-ecommerce')?.status).toBe('reverted')
			// @katlux/mcp has no dependency on @katlux/toolkit
			expect(outcome.results.find(r => r.name === '@katlux/mcp')?.status).toBe('published')

			// Dependent packages must NEVER have npm publish invoked
			expect(publishedDirs).not.toContain(toolkit.dir)
			expect(publishedDirs).not.toContain(presetModern.dir)
			expect(publishedDirs).not.toContain(blockEcommerce.dir)

			// Skipped & reverted packages must be restored to snapshot versions & dependencies
			const restoredToolkit = JSON.parse(fs.readFileSync(toolkit.jsonPath, 'utf-8'))
			expect(restoredToolkit.version).toBe('0.1.1-alpha.145')
			const restoredPreset = JSON.parse(fs.readFileSync(presetModern.jsonPath, 'utf-8'))
			expect(restoredPreset.version).toBe('0.1.1-alpha.119')
			expect(restoredPreset.dependencies['@katlux/toolkit']).toBe('^0.1.1-alpha.145')
		})

		it('transitively cascade-aborts toolkit and downstream packages when @katlux/providers is skipped', async () => {
			const { providers, toolkit, presetModern, blockEcommerce } = createMockMonorepo()
			const pkgs = [providers, toolkit, presetModern, blockEcommerce]
			const snapshots = snapshotPackageJsons(pkgs)

			const releasePlan = [
				{ ...providers, currentVersion: providers.version, targetVersion: '0.1.1-alpha.134', targetChannel: 'alpha' },
				{ ...toolkit, currentVersion: toolkit.version, targetVersion: '0.1.1-alpha.146', targetChannel: 'alpha' },
				{ ...presetModern, currentVersion: presetModern.version, targetVersion: '0.1.1-alpha.120', targetChannel: 'alpha' },
				{ ...blockEcommerce, currentVersion: blockEcommerce.version, targetVersion: '0.1.1-alpha.120', targetChannel: 'alpha' }
			]

			const publishedDirs: string[] = []
			const execMock = vi.fn().mockImplementation((cmd: string, opts: { cwd: string }) => {
				if (cmd.startsWith('npm publish')) {
					if (opts.cwd === providers.dir) {
						throw new Error('EOTP')
					}
					publishedDirs.push(opts.cwd)
				}
			})

			const outcome = await allowExpectedWarnings(() =>
				executeReleasePlan(releasePlan, snapshots, {
					isDryRun: false,
					execFn: execMock as any,
					askFn: vi.fn().mockResolvedValue('s')
				})
			)

			expect(outcome.aborted).toBe(true)
			expect(publishedDirs).toHaveLength(0)
			expect(outcome.results.find(r => r.name === '@katlux/providers')?.status).toBe('skipped')
			expect(outcome.results.find(r => r.name === '@katlux/toolkit')?.status).toBe('reverted')
			expect(outcome.results.find(r => r.name === '@katlux/preset-modern')?.status).toBe('reverted')
			expect(outcome.results.find(r => r.name === '@katlux/block-ecommerce')?.status).toBe('reverted')
		})

		it('allows non-dependent packages to publish if only a leaf package is skipped', async () => {
			const { providers, toolkit, presetModern, blockEcommerce } = createMockMonorepo()
			const pkgs = [providers, toolkit, presetModern, blockEcommerce]
			const snapshots = snapshotPackageJsons(pkgs)

			const releasePlan = [
				{ ...providers, currentVersion: providers.version, targetVersion: '0.1.1-alpha.134', targetChannel: 'alpha' },
				{ ...toolkit, currentVersion: toolkit.version, targetVersion: '0.1.1-alpha.146', targetChannel: 'alpha' },
				{ ...presetModern, currentVersion: presetModern.version, targetVersion: '0.1.1-alpha.120', targetChannel: 'alpha' },
				{ ...blockEcommerce, currentVersion: blockEcommerce.version, targetVersion: '0.1.1-alpha.120', targetChannel: 'alpha' }
			]

			const publishedDirs: string[] = []
			const execMock = vi.fn().mockImplementation((cmd: string, opts: { cwd: string }) => {
				if (cmd.startsWith('npm publish')) {
					if (opts.cwd === presetModern.dir) {
						throw new Error('403 Forbidden')
					}
					publishedDirs.push(opts.cwd)
				}
			})

			const outcome = await allowExpectedWarnings(() =>
				executeReleasePlan(releasePlan, snapshots, {
					isDryRun: false,
					execFn: execMock as any,
					askFn: vi.fn().mockResolvedValue('s')
				})
			)

			expect(outcome.aborted).toBe(false)
			expect(outcome.results.find(r => r.name === '@katlux/providers')?.status).toBe('published')
			expect(outcome.results.find(r => r.name === '@katlux/toolkit')?.status).toBe('published')
			expect(outcome.results.find(r => r.name === '@katlux/preset-modern')?.status).toBe('skipped')
			expect(outcome.results.find(r => r.name === '@katlux/block-ecommerce')?.status).toBe('published')
			expect(publishedDirs).toEqual([providers.dir, toolkit.dir, blockEcommerce.dir])
		})
	})

	describe('Changelog validation, Conventional Commits generation & README sync', () => {
		const tempDirs: string[] = []
		const createTempWorkspace = () => {
			const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'katlux-changelog-test-'))
			tempDirs.push(dir)
			return dir
		}

		afterEach(() => {
			while (tempDirs.length > 0) {
				const dir = tempDirs.pop()!
				if (fs.existsSync(dir)) {
					fs.rmSync(dir, { recursive: true, force: true })
				}
			}
		})
		it('parses conventional commits including breaking changes and infers free-form commit sections', () => {
			expect(parseConventionalCommit('feat(toolkit): add telemetry hook')).toMatchObject({
				type: 'feat',
				scope: 'toolkit',
				breaking: false,
				description: 'add telemetry hook',
				section: 'Added'
			})
			expect(parseConventionalCommit('fix(datatable)!: remove legacy row-click event')).toMatchObject({
				type: 'fix',
				scope: 'datatable',
				breaking: true,
				description: 'remove legacy row-click event',
				section: 'Breaking Changes'
			})
			expect(parseConventionalCommit('BUG-075 resolve MultiTabs warning noise')).toMatchObject({
				section: 'Fixed',
				breaking: false
			})
		})

		it('generates structured Keep-a-Changelog sections grouped by category and package manifest', () => {
			const md = generateChangelogSection({
				version: '0.3.1-alpha',
				date: '2026-11-16',
				commits: [
					'feat(mcp): add preset scaffold validation',
					'fix(toolkit): guard deprecated MultiTabs warning once',
					'feat(charts)!: drop legacy axis prop',
					'release: bump packages'
				],
				releasePlan: [
					{ name: '@katlux/toolkit', targetVersion: '0.1.1-alpha.147' },
					{ name: '@katlux/mcp', targetVersion: '0.1.0-alpha.26' }
				]
			})

			expect(md).toContain('## [0.3.1-alpha] - 2026-11-16')
			expect(md).toContain('`@katlux/toolkit@0.1.1-alpha.147`, `@katlux/mcp@0.1.0-alpha.26`')
			expect(md).toContain('### Breaking Changes')
			expect(md).toContain('- **charts:** drop legacy axis prop')
			expect(md).toContain('### Added')
			expect(md).toContain('- **mcp:** add preset scaffold validation')
			expect(md).toContain('### Fixed')
			expect(md).toContain('- **toolkit:** guard deprecated MultiTabs warning once')
			expect(md).not.toContain('release: bump packages')
		})

		it('validates valid CHANGELOG.md and rejects missing, headerless, placeholder, or empty changelogs', () => {
			const tmpDir = createTempWorkspace()
			const validPath = path.join(tmpDir, 'CHANGELOG.md')
			fs.writeFileSync(
				validPath,
				'# Changelog\n\n## [Unreleased]\n\n## [0.3.0-alpha] - 2026-11-16\n\n### Added\n- Initial open-source manifest\n',
				'utf-8'
			)

			const ok = validateChangelog(validPath, [{ name: '@katlux/toolkit', targetVersion: '0.1.1-alpha.147' }])
			expect(ok).toMatchObject({ valid: true, releaseSectionsCount: 2 })

			expect(() => validateChangelog(path.join(tmpDir, 'MISSING.md'))).toThrow(/missing file/)

			const noHeaderPath = path.join(tmpDir, 'NO_HEADER.md')
			fs.writeFileSync(noHeaderPath, '## [0.1.0] - 2026-01-01\n- change\n', 'utf-8')
			expect(() => validateChangelog(noHeaderPath)).toThrow(/missing "# Changelog"/)

			const placeholderPath = path.join(tmpDir, 'PLACEHOLDER.md')
			fs.writeFileSync(placeholderPath, '# Changelog\n\n## [0.1.0]\n\n- TODO write notes\n', 'utf-8')
			expect(() => validateChangelog(placeholderPath)).toThrow(/placeholder text/)

			const emptyBulletsPath = path.join(tmpDir, 'EMPTY.md')
			fs.writeFileSync(emptyBulletsPath, '# Changelog\n\n## [0.1.0]\n\nNothing documented.\n', 'utf-8')
			expect(() => validateChangelog(emptyBulletsPath)).toThrow(/no bullet entries/)
		})

		it('syncs new release section below [Unreleased] without clobbering history and respects dry-run', () => {
			const tmpDir = createTempWorkspace()
			const changelogPath = path.join(tmpDir, 'CHANGELOG.md')
			const initial = '# Changelog\n\n## [Unreleased]\n\n## [0.3.0-alpha] - 2026-11-15\n\n### Fixed\n- Older fix\n'
			fs.writeFileSync(changelogPath, initial, 'utf-8')

			const dryRes = syncChangelog(changelogPath, {
				version: '0.3.1-alpha',
				date: '2026-11-16',
				commits: ['feat(toolkit): add badge sync'],
				isDryRun: true
			})
			expect(dryRes.updated).toBe(true)
			expect(dryRes.dryRun).toBe(true)
			expect(fs.readFileSync(changelogPath, 'utf-8')).toBe(initial)

			const liveRes = syncChangelog(changelogPath, {
				version: '0.3.1-alpha',
				date: '2026-11-16',
				commits: ['feat(toolkit): add badge sync'],
				isDryRun: false
			})
			expect(liveRes.updated).toBe(true)
			const updated = fs.readFileSync(changelogPath, 'utf-8')
			expect(updated.indexOf('## [0.3.1-alpha] - 2026-11-16')).toBeLessThan(updated.indexOf('## [0.3.0-alpha] - 2026-11-15'))
			expect(updated).toContain('- Older fix')

			const duplicateRes = syncChangelog(changelogPath, {
				version: '0.3.1-alpha',
				commits: ['feat(toolkit): duplicate']
			})
			expect(duplicateRes.alreadyPresent).toBe(true)
			expect(duplicateRes.updated).toBe(false)
		})

		it('syncs root README table and package README shields.io badges with hyphen escaping and respects dry-run', () => {
			const tmpDir = createTempWorkspace()
			const pkgDir = path.join(tmpDir, 'packages', 'katlux-toolkit')
			fs.mkdirSync(pkgDir, { recursive: true })

			const rootReadmePath = path.join(tmpDir, 'README.md')
			const pkgReadmePath = path.join(pkgDir, 'README.md')

			const initialRoot = '| Package | Version |\n| :--- | :--- |\n| `@katlux/toolkit` | `0.1.1-alpha.146` |\n'
			const initialPkg = '# @katlux/toolkit\n\n[![npm version](https://img.shields.io/badge/version-0.1.1--alpha.146-orange.svg)](https://www.npmjs.com/package/@katlux/toolkit)\n'
			fs.writeFileSync(rootReadmePath, initialRoot, 'utf-8')
			fs.writeFileSync(pkgReadmePath, initialPkg, 'utf-8')

			const plan = [{ name: '@katlux/toolkit', dir: pkgDir, targetVersion: '0.1.1-alpha.147' }]

			const dryUpdated = syncReadmeVersions(plan, true, tmpDir)
			expect(dryUpdated).toEqual(['README.md', path.join('packages', 'katlux-toolkit', 'README.md')])
			expect(fs.readFileSync(rootReadmePath, 'utf-8')).toBe(initialRoot)
			expect(fs.readFileSync(pkgReadmePath, 'utf-8')).toBe(initialPkg)

			const liveUpdated = syncReadmeVersions(plan, false, tmpDir)
			expect(liveUpdated).toEqual(['README.md', path.join('packages', 'katlux-toolkit', 'README.md')])
			expect(fs.readFileSync(rootReadmePath, 'utf-8')).toContain('| `@katlux/toolkit` | `0.1.1-alpha.147` |')
			expect(fs.readFileSync(pkgReadmePath, 'utf-8')).toContain('version-0.1.1--alpha.147-orange.svg')
		})
	})
})

