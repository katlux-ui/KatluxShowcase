import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { allowExpectedWarnings } from '../setup'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {
	parseVersion,
	suggestNextVersion,
	sortPackagesTopologically,
	snapshotPackageJsons,
	restoreUnpublishedPackages,
	formatSummaryTable,
	runPreflight,
	prebuildPackages,
	runSyncTags,
	executeReleasePlan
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
		it('sorts core packages before presets, consumer tools, and MCP plugins after @katlux/mcp-core', () => {
			const unsorted = [
				{ name: '@katlux/mcp-workflow' },
				{ name: '@katlux/mcp-helper' },
				{ name: '@katlux/preset-modern' },
				{ name: '@katlux/mcp-core' },
				{ name: '@katlux/toolkit' },
				{ name: '@katlux/block-ecommerce' },
				{ name: '@katlux/providers' },
				{ name: '@katlux/preset-dark' }
			]

			const sorted = sortPackagesTopologically(unsorted)
			const names = sorted.map(p => p.name)

			expect(names[0]).toBe('@katlux/providers')
			expect(names.indexOf('@katlux/mcp-core')).toBeLessThan(names.indexOf('@katlux/toolkit'))
			expect(names.indexOf('@katlux/toolkit')).toBeLessThan(names.indexOf('@katlux/preset-modern'))
			expect(names.indexOf('@katlux/mcp-core')).toBeLessThan(names.indexOf('@katlux/mcp-helper'))
			expect(names.indexOf('@katlux/mcp-core')).toBeLessThan(names.indexOf('@katlux/mcp-workflow'))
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
			// eslint-disable-next-line no-control-regex -- Strip ANSI SGR escape sequences in test assertion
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
		it('runs build:packages, typecheck:all, lint, and npm run test:coverage', () => {
			const execMock = vi.fn()
			runPreflight({ execFn: execMock as any, skip: false })

			expect(execMock).toHaveBeenCalledTimes(4)
			expect(execMock).toHaveBeenNthCalledWith(1, 'npm run build:packages', { stdio: 'inherit' })
			expect(execMock).toHaveBeenNthCalledWith(2, 'npm run typecheck:all', { stdio: 'inherit' })
			expect(execMock).toHaveBeenNthCalledWith(3, 'npm run lint', { stdio: 'inherit' })
			expect(execMock).toHaveBeenNthCalledWith(4, 'npm run test:coverage', { stdio: 'inherit' })
		})

		it('aborts and does not run later checks if build:packages fails', () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd === 'npm run build:packages') {
					throw new Error('Build failed')
				}
			})

			allowExpectedWarnings(() => {
				expect(() => runPreflight({ execFn: execMock as any, skip: false })).toThrow('Build failed')
			})
			expect(execMock).toHaveBeenCalledTimes(1)
		})

		it('aborts and does not run tests if typecheck:all fails', () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd === 'npm run typecheck:all') {
					throw new Error('Typecheck failed')
				}
			})

			allowExpectedWarnings(() => {
				expect(() => runPreflight({ execFn: execMock as any, skip: false })).toThrow('Typecheck failed')
			})
			expect(execMock).toHaveBeenCalledTimes(2)
		})

		it('aborts publication when test:coverage fails', () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd === 'npm run test:coverage') {
					throw new Error('Coverage threshold not met')
				}
			})

			allowExpectedWarnings(() => {
				expect(() => runPreflight({ execFn: execMock as any, skip: false })).toThrow('Coverage threshold not met')
			})
			expect(execMock).toHaveBeenCalledTimes(4)
			expect(execMock).toHaveBeenNthCalledWith(4, 'npm run test:coverage', { stdio: 'inherit' })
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

			allowExpectedWarnings(() => {
				expect(() => prebuildPackages(plan, { isDryRun: false, execFn: execMock as any })).toThrow(
					'Build syntax error'
				)
			})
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

			const results = await allowExpectedWarnings(() =>
				runSyncTags(samplePkgs, {
					isDryRun: true,
					atomicTagArg: 'latest',
					execFn: execMock as any,
					isYes: true,
					skipOtpPrompt: true
				})
			)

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

			const results = await allowExpectedWarnings(() =>
				runSyncTags([samplePkgs[0]], {
					isDryRun: false,
					atomicTagArg: 'latest',
					explicitVersionArg: '0.1.1-alpha.145',
					otpFlag: ' --otp=123456',
					execFn: execMock as any,
					isYes: true,
					skipOtpPrompt: true
				})
			)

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

			const results = await allowExpectedWarnings(() =>
				runSyncTags([samplePkgs[0]], {
					isDryRun: false,
					atomicTagArg: 'latest',
					explicitVersionArg: '0.1.1-alpha.145',
					otpFlag: ' --otp=123456',
					execFn: execMock as any,
					isYes: true,
					forceLatest: true,
					skipOtpPrompt: true
				})
			)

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
			const cancelled = await allowExpectedWarnings(() =>
				runSyncTags([samplePkgs[0]], {
					isDryRun: false,
					atomicTagArg: 'latest',
					explicitVersionArg: '0.1.1-rc.2',
					execFn: execMock as any,
					prompt: cancelPrompt,
					skipOtpPrompt: true
				})
			)
			expect(cancelled).toEqual([])
			expect(execMock.mock.calls.filter(c => c[0].includes('npm dist-tag add'))).toHaveLength(0)

			const confirmPrompt = { ask: vi.fn().mockResolvedValue('force'), close: vi.fn() }
			const confirmed = await allowExpectedWarnings(() =>
				runSyncTags([samplePkgs[0]], {
					isDryRun: false,
					atomicTagArg: 'latest',
					explicitVersionArg: '0.1.1-rc.2',
					otpFlag: ' --otp=999999',
					execFn: execMock as any,
					prompt: confirmPrompt,
					skipOtpPrompt: true
				})
			)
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

		it('unwraps array-formatted npm view dist-tags --json output in the summary table', async () => {
			const execMock = vi.fn().mockImplementation((cmd: string) => {
				if (cmd.startsWith('npm view')) {
					return JSON.stringify([{ latest: '0.1.0-alpha.26', alpha: '0.1.0-alpha.28' }])
				}
				return ''
			})
			const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

			try {
				const results = await allowExpectedWarnings(() =>
					runSyncTags([{ name: '@katlux/mcp-core', version: '0.1.0-alpha.28' }], {
						isDryRun: true,
						atomicTagArg: 'latest',
						execFn: execMock as any,
						isYes: true,
						skipOtpPrompt: true
					})
				)

				expect(results).toHaveLength(1)
				expect(results[0].status).toBe('simulated')
				const tableOutput = logSpy.mock.calls.map(c => String(c[0])).join('\n')
				expect(tableOutput).toContain('0.1.0-alpha.26')
				expect(tableOutput).toContain('0.1.0-alpha.28')
			} finally {
				logSpy.mockRestore()
			}
		})
	})

	describe('BUG-114: Release Pipeline Hardening', () => {
		it('cascade-aborts @katlux/toolkit when @katlux/mcp-core fails and is skipped', async () => {
			const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'katlux-bug114-'))
			try {
				const mcpCoreDir = path.join(tmpDir, 'mcp-core')
				const toolkitDir = path.join(tmpDir, 'toolkit')
				fs.mkdirSync(mcpCoreDir, { recursive: true })
				fs.mkdirSync(toolkitDir, { recursive: true })

				const mcpCoreJson = path.join(mcpCoreDir, 'package.json')
				const toolkitJson = path.join(toolkitDir, 'package.json')
				fs.writeFileSync(mcpCoreJson, JSON.stringify({ name: '@katlux/mcp-core', version: '0.1.0-alpha.1' }, null, '\t'))
				fs.writeFileSync(toolkitJson, JSON.stringify({ name: '@katlux/toolkit', version: '0.1.1-alpha.1', katlux: { mcpVersion: '0.1.0-alpha.1' } }, null, '\t'))

				const plan = sortPackagesTopologically([
					{ name: '@katlux/toolkit', dir: toolkitDir, jsonPath: toolkitJson, currentVersion: '0.1.1-alpha.1', targetVersion: '0.1.1-alpha.2', targetChannel: 'alpha' },
					{ name: '@katlux/mcp-core', dir: mcpCoreDir, jsonPath: mcpCoreJson, currentVersion: '0.1.0-alpha.1', targetVersion: '0.1.0-alpha.2', targetChannel: 'alpha' }
				])
				expect(plan.map(p => p.name)).toEqual(['@katlux/mcp-core', '@katlux/toolkit'])

				const snapshots = snapshotPackageJsons(plan)
				const execMock = vi.fn((cmd: string) => {
					if (cmd.startsWith('npm publish')) throw new Error('EOTP')
				})
				const askMock = vi.fn().mockResolvedValue('s')

				const results = plan.map(item => ({
					name: item.name, targetVersion: item.targetVersion, targetChannel: item.targetChannel,
					currentVersion: item.currentVersion, status: 'pending', details: ''
				}))
				await allowExpectedWarnings(() =>
					executeReleasePlan(plan, snapshots, {
						isDryRun: false,
						alreadyPrepared: true,
						results,
						execFn: execMock as any,
						askFn: askMock
					})
				)

				expect(results[0].status).toBe('skipped')
				expect(results[1].status).toBe('reverted')
				expect(results[1].details).toContain('@katlux/mcp-core')
			} finally {
				fs.rmSync(tmpDir, { recursive: true, force: true })
			}
		})

		it('runs prebuildPackages before npm publish when alreadyPrepared is false', async () => {
			const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'katlux-bug114-prebuild-'))
			try {
				const pkgDir = path.join(tmpDir, 'pkg')
				fs.mkdirSync(pkgDir, { recursive: true })
				const pkgJsonPath = path.join(pkgDir, 'package.json')
				fs.writeFileSync(pkgJsonPath, JSON.stringify({ name: '@katlux/mcp-core', version: '0.1.0-alpha.1' }, null, '\t'))

				const plan = [
					{ name: '@katlux/mcp-core', dir: pkgDir, jsonPath: pkgJsonPath, currentVersion: '0.1.0-alpha.1', targetVersion: '0.1.0-alpha.2', targetChannel: 'alpha' }
				]
				const snapshots = snapshotPackageJsons(plan)
				const calls: string[] = []
				const execMock = vi.fn((cmd: string) => {
					calls.push(cmd)
				})

				await executeReleasePlan(plan, snapshots, {
					isDryRun: false,
					alreadyPrepared: false,
					execFn: execMock as any
				})

				expect(calls[0]).toBe('npm run build')
				expect(calls[1]).toContain('npm publish --tag alpha')
			} finally {
				fs.rmSync(tmpDir, { recursive: true, force: true })
			}
		})

		it('blocks publishing a pre-release version with latest dist-tag in executeReleasePlan without forceLatest', async () => {
			const plan = [
				{ name: '@katlux/toolkit', dir: '/tmp', jsonPath: '/tmp/package.json', currentVersion: '0.1.1-alpha.1', targetVersion: '0.1.1-alpha.2', targetChannel: 'latest' }
			]
			await allowExpectedWarnings(async () => {
				await expect(
					executeReleasePlan(plan, new Map(), {
						isDryRun: false,
						alreadyPrepared: true,
						forceLatest: false,
						execFn: vi.fn() as any
					})
				).rejects.toThrow(/Pre-release version\(s\) cannot be published with 'latest' dist-tag/)
			})
		})
	})
})
