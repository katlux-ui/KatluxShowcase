import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {
	parseVersion,
	isPrereleaseVersion,
	suggestNextVersion,
	sortPackagesTopologically,
	snapshotPackageJsons,
	restoreUnpublishedPackages,
	formatSummaryTable,
	applyReleasePlanToPackageJsons,
	prebuildPackages,
	prepareAndPrebuild,
	runPreflight,
	executeReleasePlan,
	runSyncTags,
	syncSkillDocs
} from '../../publish.mjs'

describe('Release Tooling (publish.mjs)', () => {
	describe('parseVersion', () => {
		it('parses prerelease version strings correctly', () => {
			expect(parseVersion('0.1.1-alpha.145')).toEqual({
				base: '0.1.1',
				channel: 'alpha',
				num: 145
			})
			expect(parseVersion('1.0.0-beta.0')).toEqual({
				base: '1.0.0',
				channel: 'beta',
				num: 0
			})
			expect(parseVersion('2.0.0-rc.3')).toEqual({
				base: '2.0.0',
				channel: 'rc',
				num: 3
			})
		})

		it('parses standard semver latest versions correctly', () => {
			expect(parseVersion('1.2.3')).toEqual({
				base: '1.2.3',
				channel: 'latest',
				num: null
			})
			expect(parseVersion('0.1.0')).toEqual({
				base: '0.1.0',
				channel: 'latest',
				num: null
			})
		})

		it('handles fallback strings safely', () => {
			expect(parseVersion('custom-build-xyz')).toEqual({
				base: 'custom-build-xyz',
				channel: 'latest',
				num: null
			})
		})
	})

	describe('suggestNextVersion', () => {
		it('increments prerelease number within same channel', () => {
			expect(suggestNextVersion('0.1.1-alpha.145', 'alpha')).toBe('0.1.1-alpha.146')
			expect(suggestNextVersion('0.1.0-beta.0', 'beta')).toBe('0.1.0-beta.1')
		})

		it('increments patch version for latest release in same channel', () => {
			expect(suggestNextVersion('1.2.3', 'latest')).toBe('1.2.4')
			expect(suggestNextVersion('0.1.0', 'latest')).toBe('0.1.1')
		})

		it('transitions from one prerelease channel to another with .0 index', () => {
			expect(suggestNextVersion('0.1.1-alpha.145', 'beta')).toBe('0.1.1-beta.0')
			expect(suggestNextVersion('0.1.1-beta.2', 'rc')).toBe('0.1.1-rc.0')
		})

		it('transitions from prerelease to latest by stripping channel tag', () => {
			expect(suggestNextVersion('0.1.1-alpha.145', 'latest')).toBe('0.1.1')
			expect(suggestNextVersion('1.0.0-rc.5', 'latest')).toBe('1.0.0')
		})

		it('transitions from latest to prerelease', () => {
			expect(suggestNextVersion('1.2.3', 'alpha')).toBe('1.2.3-alpha.0')
		})
	})

	describe('sortPackagesTopologically', () => {
		it('sorts core packages before presets and consumer tools', () => {
			const unsorted = [
				{ name: '@katlux/mcp' },
				{ name: '@katlux/preset-modern' },
				{ name: '@katlux/toolkit' },
				{ name: '@katlux/block-ecommerce' },
				{ name: '@katlux/providers' },
				{ name: '@katlux/preset-dark' }
			]

			const sorted = sortPackagesTopologically(unsorted)
			const names = sorted.map(p => p.name)

			expect(names[0]).toBe('@katlux/providers')
			expect(names[1]).toBe('@katlux/toolkit')
			expect(names.indexOf('@katlux/toolkit')).toBeLessThan(names.indexOf('@katlux/preset-modern'))
			expect(names.indexOf('@katlux/preset-modern')).toBeLessThan(names.indexOf('@katlux/mcp'))
		})
	})

	describe('In-Memory Snapshots and Atomic Rollback', () => {
		let tempDir: string
		let pkgA: { name: string; jsonPath: string; dir: string }
		let pkgB: { name: string; jsonPath: string; dir: string }
		let pkgC: { name: string; jsonPath: string; dir: string }

		beforeEach(() => {
			tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'katlux-rollback-test-'))
			const dirA = path.join(tempDir, 'pkg-a')
			const dirB = path.join(tempDir, 'pkg-b')
			const dirC = path.join(tempDir, 'pkg-c')
			fs.mkdirSync(dirA, { recursive: true })
			fs.mkdirSync(dirB, { recursive: true })
			fs.mkdirSync(dirC, { recursive: true })

			pkgA = { name: '@katlux/pkg-a', dir: dirA, jsonPath: path.join(dirA, 'package.json') }
			pkgB = { name: '@katlux/pkg-b', dir: dirB, jsonPath: path.join(dirB, 'package.json') }
			pkgC = { name: '@katlux/pkg-c', dir: dirC, jsonPath: path.join(dirC, 'package.json') }

			fs.writeFileSync(pkgA.jsonPath, JSON.stringify({ name: pkgA.name, version: '1.0.0' }, null, 2))
			fs.writeFileSync(pkgB.jsonPath, JSON.stringify({ name: pkgB.name, version: '1.0.0' }, null, 2))
			fs.writeFileSync(pkgC.jsonPath, JSON.stringify({ name: pkgC.name, version: '1.0.0' }, null, 2))
		})

		afterEach(() => {
			if (fs.existsSync(tempDir)) {
				fs.rmSync(tempDir, { recursive: true, force: true })
			}
		})

		it('snapshots package.json contents into memory', () => {
			const snapshots = snapshotPackageJsons([pkgA, pkgB, pkgC])

			expect(snapshots.has(pkgA.jsonPath)).toBe(true)
			expect(snapshots.has(pkgB.jsonPath)).toBe(true)
			expect(snapshots.has(pkgC.jsonPath)).toBe(true)

			const parsedA = JSON.parse(snapshots.get(pkgA.jsonPath)!)
			expect(parsedA.version).toBe('1.0.0')
		})

		it('restores only unpublished mutated packages, leaving published packages intact', () => {
			const snapshots = snapshotPackageJsons([pkgA, pkgB, pkgC])

			// Mutate all 3 packages on disk (simulating release loop)
			fs.writeFileSync(pkgA.jsonPath, JSON.stringify({ name: pkgA.name, version: '1.1.0' }, null, 2))
			fs.writeFileSync(pkgB.jsonPath, JSON.stringify({ name: pkgB.name, version: '1.1.0' }, null, 2))
			fs.writeFileSync(pkgC.jsonPath, JSON.stringify({ name: pkgC.name, version: '1.1.0' }, null, 2))

			// Only pkgA was published successfully to npm
			const publishedPackages = new Set([pkgA.name])

			const restored = restoreUnpublishedPackages([pkgA, pkgB, pkgC], publishedPackages, snapshots)

			expect(restored).toEqual([pkgB.name, pkgC.name])

			// pkgA should remain at mutated version 1.1.0
			const finalA = JSON.parse(fs.readFileSync(pkgA.jsonPath, 'utf-8'))
			expect(finalA.version).toBe('1.1.0')

			// pkgB and pkgC should be cleanly reverted to 1.0.0
			const finalB = JSON.parse(fs.readFileSync(pkgB.jsonPath, 'utf-8'))
			expect(finalB.version).toBe('1.0.0')

			const finalC = JSON.parse(fs.readFileSync(pkgC.jsonPath, 'utf-8'))
			expect(finalC.version).toBe('1.0.0')
		})

		it('does not touch packages whose contents were not modified on disk', () => {
			const snapshots = snapshotPackageJsons([pkgA, pkgB, pkgC])

			// Only pkgB was mutated
			fs.writeFileSync(pkgB.jsonPath, JSON.stringify({ name: pkgB.name, version: '2.0.0' }, null, 2))

			const publishedPackages = new Set<string>()
			const restored = restoreUnpublishedPackages([pkgA, pkgB, pkgC], publishedPackages, snapshots)

			// Only pkgB needed restoration
			expect(restored).toEqual([pkgB.name])
		})
	})

	describe('formatSummaryTable', () => {
		it('renders clean status table with correct counts', () => {
			const results = [
				{
					name: '@katlux/providers',
					targetVersion: '0.1.1-alpha.133',
					targetChannel: 'alpha',
					status: 'published',
					details: 'Published to npm (tag: alpha)'
				},
				{
					name: '@katlux/toolkit',
					targetVersion: '0.1.1-alpha.146',
					targetChannel: 'alpha',
					status: 'skipped',
					details: 'Skipped by operator'
				},
				{
					name: '@katlux/preset-modern',
					targetVersion: '0.1.0-alpha.50',
					targetChannel: 'alpha',
					status: 'reverted',
					details: 'Not attempted (release aborted)'
				},
				{
					name: '@katlux/mcp',
					targetVersion: '0.1.0-alpha.25',
					targetChannel: 'alpha',
					status: 'failed',
					details: 'Max retries exhausted'
				}
			]

			const formatted = formatSummaryTable(results)
			const plain = formatted.replace(/\x1b\[[0-9;]*m/g, '')

			expect(plain).toContain('@katlux/providers')
			expect(plain).toContain('0.1.1-alpha.133')
			expect(plain).toContain('published')
			expect(plain).toContain('skipped')
			expect(plain).toContain('reverted')
			expect(plain).toContain('failed')
			expect(plain).toContain('1 Published, 1 Skipped, 1 Reverted, 1 Failed')
		})
	})

	describe('runPreflight', () => {
		it('runs typecheck:all followed by npm run test', () => {
			const execMock = vi.fn()
			runPreflight({ execFn: execMock as any, skip: false })

			expect(execMock).toHaveBeenCalledTimes(2)
			expect(execMock).toHaveBeenNthCalledWith(1, 'npm run typecheck:all', { stdio: 'inherit' })
			expect(execMock).toHaveBeenNthCalledWith(2, 'npm run test', { stdio: 'inherit' })
		})

		it('aborts and does not run tests if typecheck:all fails', () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd === 'npm run typecheck:all') {
					throw new Error('Typecheck failed')
				}
			})

			expect(() => runPreflight({ execFn: execMock as any, skip: false })).toThrow('Typecheck failed')
			expect(execMock).toHaveBeenCalledTimes(1)
		})

		it('skips execution when skip flag is true', () => {
			const execMock = vi.fn()
			runPreflight({ execFn: execMock as any, skip: true })

			expect(execMock).not.toHaveBeenCalled()
		})
	})

	describe('prebuildPackages', () => {
		it('executes npm run build for each selected package in order', () => {
			const plan = [
				{ name: '@katlux/providers', dir: '/path/to/providers' },
				{ name: '@katlux/toolkit', dir: '/path/to/toolkit' }
			]

			const execMock = vi.fn()
			prebuildPackages(plan, { isDryRun: false, execFn: execMock as any })

			expect(execMock).toHaveBeenCalledTimes(2)
			expect(execMock).toHaveBeenNthCalledWith(1, 'npm run build', {
				cwd: '/path/to/providers',
				stdio: 'inherit'
			})
			expect(execMock).toHaveBeenNthCalledWith(2, 'npm run build', {
				cwd: '/path/to/toolkit',
				stdio: 'inherit'
			})
		})

		it('skips execution in dry-run mode', () => {
			const plan = [
				{ name: '@katlux/providers', dir: '/path/to/providers' }
			]

			const execMock = vi.fn()
			prebuildPackages(plan, { isDryRun: true, execFn: execMock as any })

			expect(execMock).not.toHaveBeenCalled()
		})

		it('throws if a build command fails', () => {
			const plan = [{ name: '@katlux/toolkit', dir: '/path/to/toolkit' }]
			const execMock = vi.fn().mockImplementation(() => {
				throw new Error('Build syntax error')
			})

			expect(() => prebuildPackages(plan, { isDryRun: false, execFn: execMock as any })).toThrow(
				'Build syntax error'
			)
		})
	})

	describe('runSyncTags (Dist-Tag Synchronizer)', () => {
		const samplePkgs = [
			{ name: '@katlux/toolkit', version: '0.1.1-alpha.145' },
			{ name: '@katlux/mcp', version: '0.1.0-alpha.24' }
		]

		it('supports dry-run dist-tag simulation without executing mutations', async () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd.startsWith('npm view')) {
					return JSON.stringify({ latest: '0.1.0-beta.0', alpha: '0.1.1-alpha.145' })
				}
				return ''
			})

			const results = await runSyncTags(samplePkgs, {
				isDryRun: true,
				atomicTagArg: 'latest',
				execFn: execMock as any,
				isYes: true,
				skipOtpPrompt: true
			})

			expect(results).toHaveLength(2)
			expect(results[0].status).toBe('simulated')
			expect(results[0].targetChannel).toBe('latest')
			expect(results[0].targetVersion).toBe('0.1.1-alpha.145')

			// Ensure npm dist-tag add was NOT executed in dry-run mode
			const addCalls = execMock.mock.calls.filter(call => call[0].includes('npm dist-tag add'))
			expect(addCalls).toHaveLength(0)
		})

		it('executes npm dist-tag add with target tag and OTP flag for stable versions', async () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd.startsWith('npm view')) {
					return JSON.stringify({ latest: '0.1.0', alpha: '0.1.1-alpha.145' })
				}
				return ''
			})

			const results = await runSyncTags([samplePkgs[0]], {
				isDryRun: false,
				atomicTagArg: 'latest',
				explicitVersionArg: '0.1.1',
				otpFlag: ' --otp=123456',
				execFn: execMock as any,
				isYes: true,
				skipOtpPrompt: true
			})

			expect(results).toHaveLength(1)
			expect(results[0].status).toBe('updated')

			const addCall = execMock.mock.calls.find(call => call[0].includes('npm dist-tag add'))
			expect(addCall).toBeDefined()
			expect(addCall![0]).toBe('npm dist-tag add @katlux/toolkit@0.1.1 latest --otp=123456')
		})

		it('blocks setting latest dist-tag to a prerelease version without forceLatest in non-interactive mode', async () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd.startsWith('npm view')) {
					return JSON.stringify({ latest: '0.1.0-beta.0', alpha: '0.1.1-alpha.145' })
				}
				return ''
			})

			const results = await runSyncTags([samplePkgs[0]], {
				isDryRun: false,
				atomicTagArg: 'latest',
				explicitVersionArg: '0.1.1-alpha.145',
				otpFlag: ' --otp=123456',
				execFn: execMock as any,
				isYes: true,
				skipOtpPrompt: true
			})

			expect(results).toEqual([])
			const addCalls = execMock.mock.calls.filter(call => call[0].includes('npm dist-tag add'))
			expect(addCalls).toHaveLength(0)
		})

		it('allows setting latest dist-tag to a prerelease version when forceLatest is true', async () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd.startsWith('npm view')) {
					return JSON.stringify({ latest: '0.1.0-beta.0', alpha: '0.1.1-alpha.145' })
				}
				return ''
			})

			const results = await runSyncTags([samplePkgs[0]], {
				isDryRun: false,
				atomicTagArg: 'latest',
				explicitVersionArg: '0.1.1-alpha.145',
				otpFlag: ' --otp=123456',
				execFn: execMock as any,
				isYes: true,
				forceLatest: true,
				skipOtpPrompt: true
			})

			expect(results).toHaveLength(1)
			expect(results[0].status).toBe('updated')
			const addCall = execMock.mock.calls.find(call => call[0].includes('npm dist-tag add'))
			expect(addCall![0]).toBe('npm dist-tag add @katlux/toolkit@0.1.1-alpha.145 latest --otp=123456')
		})

		it('cancels latest prerelease assignment when interactive guard prompt is rejected and proceeds when confirmed', async () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd.startsWith('npm view')) {
					return JSON.stringify({ latest: '0.1.0-beta.0', alpha: '0.1.1-alpha.145' })
				}
				return ''
			})

			const cancelPrompt = { ask: vi.fn().mockResolvedValue(''), close: vi.fn() }
			const cancelled = await runSyncTags([samplePkgs[0]], {
				isDryRun: false,
				atomicTagArg: 'latest',
				explicitVersionArg: '0.1.1-rc.2',
				execFn: execMock as any,
				prompt: cancelPrompt,
				skipOtpPrompt: true
			})
			expect(cancelled).toEqual([])
			expect(execMock.mock.calls.filter(c => c[0].includes('npm dist-tag add'))).toHaveLength(0)

			const confirmPrompt = { ask: vi.fn().mockResolvedValue('force'), close: vi.fn() }
			const confirmed = await runSyncTags([samplePkgs[0]], {
				isDryRun: false,
				atomicTagArg: 'latest',
				explicitVersionArg: '0.1.1-rc.2',
				otpFlag: ' --otp=999999',
				execFn: execMock as any,
				prompt: confirmPrompt,
				skipOtpPrompt: true
			})
			expect(confirmed).toHaveLength(1)
			expect(confirmed[0].status).toBe('updated')
			expect(execMock.mock.calls.filter(c => c[0].includes('npm dist-tag add'))).toHaveLength(1)
		})

		it('allows syncing prerelease versions to alpha channel without forceLatest', async () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd.startsWith('npm view')) {
					return JSON.stringify({ latest: '0.1.0', alpha: '0.1.1-alpha.144' })
				}
				return ''
			})

			const results = await runSyncTags([samplePkgs[0]], {
				isDryRun: false,
				atomicTagArg: 'alpha',
				explicitVersionArg: '0.1.1-alpha.145',
				otpFlag: ' --otp=123456',
				execFn: execMock as any,
				isYes: true,
				skipOtpPrompt: true
			})

			expect(results).toHaveLength(1)
			expect(results[0].status).toBe('updated')
		})
	})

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

			expect(() => prepareAndPrebuild(releasePlan, snapshots, { isDryRun: false, execFn: execMock as any })).toThrow(
				'nuxt-module-build failed'
			)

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

			const outcome = await executeReleasePlan(releasePlan, snapshots, {
				isDryRun: false,
				execFn: execMock as any,
				askFn: askMock
			})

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

			const outcome = await executeReleasePlan(releasePlan, snapshots, {
				isDryRun: false,
				execFn: execMock as any,
				askFn: vi.fn().mockResolvedValue('s')
			})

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

			const outcome = await executeReleasePlan(releasePlan, snapshots, {
				isDryRun: false,
				execFn: execMock as any,
				askFn: vi.fn().mockResolvedValue('s')
			})

			expect(outcome.aborted).toBe(false)
			expect(outcome.results.find(r => r.name === '@katlux/providers')?.status).toBe('published')
			expect(outcome.results.find(r => r.name === '@katlux/toolkit')?.status).toBe('published')
			expect(outcome.results.find(r => r.name === '@katlux/preset-modern')?.status).toBe('skipped')
			expect(outcome.results.find(r => r.name === '@katlux/block-ecommerce')?.status).toBe('published')
			expect(publishedDirs).toEqual([providers.dir, toolkit.dir, blockEcommerce.dir])
		})
	})
})

