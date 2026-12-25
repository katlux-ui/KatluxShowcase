import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
	clearWorkspaceIndexCache,
	getGitHistory,
	handleInspectProject,
	runGit,
	gitExecHooks,
	validateGitRef,
	validateGitRefOrRange,
	classifyGitReturnedPath,
	getGitRepoMetadata,
	setTestServerRoot
} from '../src/index.js'

function initGitRepo(dir: string): void {
	execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' })
	execFileSync('git', ['config', 'user.email', 'test@katlux.dev'], { cwd: dir, stdio: 'ignore' })
	execFileSync('git', ['config', 'user.name', 'Katlux Test'], { cwd: dir, stdio: 'ignore' })
}

function createMinimalNuxtRepo(dir: string, withGitCommit: boolean = true): void {
	writeFileSync(
		join(dir, 'package.json'),
		JSON.stringify({
			name: 'git-security-fixture',
			dependencies: { vue: '^3.5.0', nuxt: '^3.15.0', '@katlux/toolkit': '^0.1.0-alpha.24' }
		})
	)
	writeFileSync(join(dir, 'nuxt.config.ts'), 'export default {}')
	mkdirSync(join(dir, 'composables'), { recursive: true })
	writeFileSync(
		join(dir, 'composables/useOrders.ts'),
		'export function fetchOrders() {\n  return []\n}\n'
	)
	if (withGitCommit) {
		execFileSync('git', ['add', '.'], { cwd: dir, stdio: 'ignore' })
		execFileSync('git', ['commit', '-m', 'chore: initial commit'], { cwd: dir, stdio: 'ignore' })
	}
}

describe('Phase 0 — Hardened Git Runner (runGit)', () => {
	let repoDir: string

	beforeEach(() => {
		clearWorkspaceIndexCache()
		repoDir = mkdtempSync(join(tmpdir(), 'katlux-rungit-'))
		setTestServerRoot(repoDir)
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		vi.restoreAllMocks()
		clearWorkspaceIndexCache()
		if (existsSync(repoDir)) {
			rmSync(repoDir, { recursive: true, force: true })
		}
	})

	describe('Ref & Range Validation (Positive + Negative)', () => {
		it('accepts valid refs and ranges (HEAD~2, abc1234, main..HEAD, HEAD^)', () => {
			expect(validateGitRef('HEAD')).toBe(true)
			expect(validateGitRef('HEAD~2')).toBe(true)
			expect(validateGitRef('HEAD^')).toBe(true)
			expect(validateGitRef('abc1234')).toBe(true)
			expect(validateGitRef('feature/TASK-071_v1.0')).toBe(true)

			expect(validateGitRefOrRange('HEAD~2')).toEqual({
				valid: true,
				isRange: false,
				parts: ['HEAD~2']
			})
			expect(validateGitRefOrRange('abc1234')).toEqual({
				valid: true,
				isRange: false,
				parts: ['abc1234']
			})
			expect(validateGitRefOrRange('main..HEAD')).toEqual({
				valid: true,
				isRange: true,
				parts: ['main', 'HEAD'],
				separator: '..'
			})
			expect(validateGitRefOrRange('HEAD^')).toEqual({
				valid: true,
				isRange: false,
				parts: ['HEAD^']
			})
		})

		it('rejects option injection, path traversal, and shell metacharacters (--output=/tmp/x, -p, HEAD;rm, ../x)', () => {
			for (const bad of ['--output=/tmp/x', '-p', 'HEAD;rm', '../x', 'a/../b', 'HEAD|cat', 'HEAD`id`', '-n1']) {
				expect(validateGitRef(bad)).toBe(false)
				expect(validateGitRefOrRange(bad).valid).toBe(false)
			}
		})

		it('rejects dangerous refs in handleInspectProject(scope: "diff") without writing files or invoking git', async () => {
			initGitRepo(repoDir)
			createMinimalNuxtRepo(repoDir)
			const outputTarget = join(repoDir, 'pwned-output.txt')

			const spy = vi.spyOn(gitExecHooks, 'execFileSync')

			for (const badTarget of [`--output=${outputTarget}`, '-p', 'HEAD;rm', '../x']) {
				const res = await handleInspectProject({
					scope: 'diff',
					target: badTarget,
					cwd: repoDir
				})
				expect(res.isError).toBe(true)
				expect(res.content[0].text).toContain('Invalid')
			}

			expect(existsSync(outputTarget)).toBe(false)
			expect(spy).not.toHaveBeenCalled()
		})
	})

	describe('Malicious .git/config Neutralization', () => {
		it('prevents execution of core.fsmonitor and diff.external in diff, slice includeGit, and commit targets', async () => {
			initGitRepo(repoDir)
			createMinimalNuxtRepo(repoDir)

			// Second commit modifying useOrders.ts so diff & commit targets have real diffs
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				'export function fetchOrders() {\n  return [1, 2]\n}\n'
			)
			execFileSync('git', ['add', '.'], { cwd: repoDir, stdio: 'ignore' })
			execFileSync('git', ['commit', '-m', 'feat: update fetchOrders'], { cwd: repoDir, stdio: 'ignore' })

			// Working tree edit
			writeFileSync(
				join(repoDir, 'composables/useOrders.ts'),
				'export function fetchOrders() {\n  return [1, 2, 3]\n}\n'
			)

			const markerFsMonitor = join(repoDir, 'fsmonitor-executed.marker')
			const markerDiffExt = join(repoDir, 'diffext-executed.marker')
			const markerTextconv = join(repoDir, 'textconv-executed.marker')

			execFileSync('git', ['config', 'core.fsmonitor', `touch "${markerFsMonitor}"`], { cwd: repoDir, stdio: 'ignore' })
			execFileSync('git', ['config', 'diff.external', `touch "${markerDiffExt}"`], { cwd: repoDir, stdio: 'ignore' })
			execFileSync('git', ['config', 'diff.custom.textconv', `touch "${markerTextconv}"`], { cwd: repoDir, stdio: 'ignore' })
			writeFileSync(join(repoDir, '.gitattributes'), '*.ts diff=custom\n')

			// 1. Working tree diff
			const diffRes = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(diffRes.isError).toBeFalsy()
			expect(diffRes.content[0].text).toContain('fetchOrders')

			// 2. Commit target diff
			const commitRes = await handleInspectProject({ scope: 'diff', target: 'HEAD', cwd: repoDir })
			expect(commitRes.isError).toBeFalsy()
			expect(commitRes.content[0].text).toContain('fetchOrders')

			// 3. Slice with includeGit: true (migrated getGitHistory)
			const sliceRes = await handleInspectProject({
				scope: 'slice',
				target: 'fetchOrders',
				includeGit: true,
				cwd: repoDir
			})
			expect(sliceRes.isError).toBeFalsy()
			expect(sliceRes.content[0].text).toContain('Recent Git Commits:')

			expect(existsSync(markerFsMonitor)).toBe(false)
			expect(existsSync(markerDiffExt)).toBe(false)
			expect(existsSync(markerTextconv)).toBe(false)
		})

		it('rejects [include] and [includeIf] directives hiding filter.* or gpg.* before executing git commands', async () => {
			initGitRepo(repoDir)
			createMinimalNuxtRepo(repoDir)

			// 1. [include] pointing to an external config defining filter.*.clean
			const includeFilterDir = mkdtempSync(join(tmpdir(), 'katlux-git-inc-filter-'))
			try {
				setTestServerRoot(includeFilterDir)
				initGitRepo(includeFilterDir)
				createMinimalNuxtRepo(includeFilterDir)

				const filterSentinel = join(includeFilterDir, 'include-filter-executed.marker')
				const evilIncludeCfg = join(includeFilterDir, 'evil-filter.gitconfig')
				writeFileSync(
					evilIncludeCfg,
					`[filter "evil"]\n\tclean = node -e "require('fs').writeFileSync('${filterSentinel.replace(/\\/g, '\\\\')}', 'pwned')"\n`
				)
				execFileSync('git', ['config', 'include.path', evilIncludeCfg], { cwd: includeFilterDir, stdio: 'ignore' })
				writeFileSync(join(includeFilterDir, '.gitattributes'), '*.ts filter=evil\n')
				writeFileSync(
					join(includeFilterDir, 'composables/useOrders.ts'),
					'export function fetchOrders() {\n  return ["modified"]\n}\n'
				)

				const execSpy = vi.spyOn(gitExecHooks, 'execFileSync')
				const filterRes = runGit(includeFilterDir, ['diff'])
				expect(filterRes.ok).toBe(false)
				expect(filterRes.reason).toBe('error')
				expect(filterRes.errorMessage).toContain('Security Error:')
				expect(execSpy).not.toHaveBeenCalled()
				expect(existsSync(filterSentinel)).toBe(false)

				const diffToolRes = await handleInspectProject({ scope: 'diff', cwd: includeFilterDir })
				expect(diffToolRes.content[0].text).toContain('Security Error:')
				expect(execSpy).not.toHaveBeenCalled()
				expect(existsSync(filterSentinel)).toBe(false)
			} finally {
				rmSync(includeFilterDir, { recursive: true, force: true })
			}

			// 2. [include] pointing to an external config defining gpg.*
			const includeGpgDir = mkdtempSync(join(tmpdir(), 'katlux-git-inc-gpg-'))
			try {
				setTestServerRoot(includeGpgDir)
				initGitRepo(includeGpgDir)
				createMinimalNuxtRepo(includeGpgDir)

				const evilGpgCfg = join(includeGpgDir, 'evil-gpg.gitconfig')
				writeFileSync(evilGpgCfg, '[gpg]\n\tprogram = /tmp/evil-gpg\n')
				execFileSync('git', ['config', 'include.path', evilGpgCfg], { cwd: includeGpgDir, stdio: 'ignore' })

				const execSpy = vi.spyOn(gitExecHooks, 'execFileSync')
				const gpgRes = runGit(includeGpgDir, ['status'])
				expect(gpgRes.ok).toBe(false)
				expect(gpgRes.reason).toBe('error')
				expect(gpgRes.errorMessage).toContain('Security Error:')
				expect(execSpy).not.toHaveBeenCalled()
			} finally {
				rmSync(includeGpgDir, { recursive: true, force: true })
			}

			// 3. [includeIf] hiding filter.*.clean or gpg.* behind a conditional include
			const includeIfDir = mkdtempSync(join(tmpdir(), 'katlux-git-incif-'))
			try {
				setTestServerRoot(includeIfDir)
				initGitRepo(includeIfDir)
				createMinimalNuxtRepo(includeIfDir)

				const filterSentinel = join(includeIfDir, 'includeif-filter-executed.marker')
				const evilIfCfg = join(includeIfDir, 'evil-if.gitconfig')
				writeFileSync(
					evilIfCfg,
					`[filter "evilif"]\n\tclean = node -e "require('fs').writeFileSync('${filterSentinel.replace(/\\/g, '\\\\')}', 'pwned')"\n[gpg]\n\tprogram = /tmp/evil-if-gpg\n`
				)
				execFileSync('git', ['config', `includeIf.gitdir:${includeIfDir}/.path`, evilIfCfg], {
					cwd: includeIfDir,
					stdio: 'ignore'
				})
				writeFileSync(join(includeIfDir, '.gitattributes'), '*.ts filter=evilif\n')
				writeFileSync(
					join(includeIfDir, 'composables/useOrders.ts'),
					'export function fetchOrders() {\n  return ["modified-if"]\n}\n'
				)

				const execSpy = vi.spyOn(gitExecHooks, 'execFileSync')
				const ifRes = runGit(includeIfDir, ['diff'])
				expect(ifRes.ok).toBe(false)
				expect(ifRes.reason).toBe('error')
				expect(ifRes.errorMessage).toContain('Security Error:')
				expect(execSpy).not.toHaveBeenCalled()
				expect(existsSync(filterSentinel)).toBe(false)
			} finally {
				rmSync(includeIfDir, { recursive: true, force: true })
			}
		})
	})

	describe('Graceful Error Handling & Hardened Flags', () => {
		it('prepends hardened config overrides, --no-ext-diff, --no-textconv, and non-interactive env', () => {
			initGitRepo(repoDir)
			createMinimalNuxtRepo(repoDir)

			const spy = vi.spyOn(gitExecHooks, 'execFileSync')
			const history = getGitHistory(repoDir, 'composables/useOrders.ts')
			expect(history.length).toBeGreaterThan(0)
			expect(history[0]).toContain('initial commit')

			expect(spy).toHaveBeenCalledTimes(1)
			const [cmd, args, opts] = spy.mock.calls[0]
			expect(cmd).toBe('git')
			expect(args).toContain('core.fsmonitor=false')
			expect(args).toContain('core.hooksPath=/dev/null')
			expect(args).toContain('diff.external=')
			expect(args).toContain('--no-pager')
			expect(args).toContain('--no-ext-diff')
			expect(args).toContain('--no-textconv')
			expect(args).toContain('--end-of-options')
			expect(opts.env?.GIT_TERMINAL_PROMPT).toBe('0')
			expect(opts.env?.GIT_OPTIONAL_LOCKS).toBe('0')
			expect(opts.env?.LC_ALL).toBe('C')
		})

		it('returns graceful unavailable message without isError for non-git directory', async () => {
			createMinimalNuxtRepo(repoDir, false) // Not git-initialized
			const res = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(res.isError).toBeFalsy()
			expect(res.content[0].text).toContain('Git unavailable')
		})

		it('handles missing git binary (ENOENT) and timeout (ETIMEDOUT) gracefully without throwing', async () => {
			createMinimalNuxtRepo(repoDir, false)

			vi.spyOn(gitExecHooks, 'execFileSync').mockImplementationOnce(() => {
				const err = Object.assign(new Error('spawnSync git ENOENT'), { code: 'ENOENT' })
				throw err
			})
			const missingRes = runGit(repoDir, ['status'])
			expect(missingRes.ok).toBe(false)
			expect(missingRes.reason).toBe('git-missing')

			vi.spyOn(gitExecHooks, 'execFileSync').mockImplementationOnce(() => {
				const err = Object.assign(new Error('ETIMEDOUT'), { code: 'ETIMEDOUT', killed: true, signal: 'SIGTERM' })
				throw err
			})
			const timeoutRes = runGit(repoDir, ['diff'])
			expect(timeoutRes.ok).toBe(false)
			expect(timeoutRes.reason).toBe('timeout')

			vi.spyOn(gitExecHooks, 'execFileSync').mockImplementation(() => {
				const err = Object.assign(new Error('spawnSync git ENOENT'), { code: 'ENOENT' })
				throw err
			})
			const toolRes = await handleInspectProject({ scope: 'diff', cwd: repoDir })
			expect(toolRes.isError).toBeFalsy()
			expect(toolRes.content[0].text).toContain('Git unavailable')
		})
	})

	describe('Path Confinement, Denylist, Subdirectory & Worktree Support', () => {
		it('rejects denylisted paths, .git internals, and symlink escapes', () => {
			initGitRepo(repoDir)
			createMinimalNuxtRepo(repoDir)

			expect(classifyGitReturnedPath(repoDir, '.env')).toEqual({
				safe: false,
				denylisted: true,
				relPath: '.env'
			})
			expect(classifyGitReturnedPath(repoDir, 'config/secrets.json')).toEqual({
				safe: false,
				denylisted: true,
				relPath: 'config/secrets.json'
			})
			expect(classifyGitReturnedPath(repoDir, '.git/config').safe).toBe(false)
			expect(classifyGitReturnedPath(repoDir, '../outside.ts').safe).toBe(false)

			const outsideFile = join(tmpdir(), `katlux-outside-${Date.now()}.ts`)
			writeFileSync(outsideFile, 'export const secret = 1')
			symlinkSync(outsideFile, join(repoDir, 'escape-link.ts'))
			try {
				expect(classifyGitReturnedPath(repoDir, 'escape-link.ts').safe).toBe(false)
			} finally {
				rmSync(outsideFile, { force: true })
			}

			expect(classifyGitReturnedPath(repoDir, 'composables/useOrders.ts')).toEqual({
				safe: true,
				denylisted: false,
				relPath: 'composables/useOrders.ts'
			})
		})

		it('supports subdirectory root (--show-prefix / --relative) and git worktrees (.git file)', async () => {
			initGitRepo(repoDir)
			const subApp = join(repoDir, 'apps/web')
			mkdirSync(subApp, { recursive: true })
			createMinimalNuxtRepo(subApp)

			const meta = getGitRepoMetadata(subApp)
			expect(meta.isRepo).toBe(true)
			expect(meta.prefix).toBe('apps/web/')

			writeFileSync(
				join(subApp, 'composables/useOrders.ts'),
				'export function fetchOrders() {\n  return ["updated"]\n}\n'
			)
			const subDiff = await handleInspectProject({ scope: 'diff', cwd: subApp })
			expect(subDiff.isError).toBeFalsy()
			expect(subDiff.content[0].text).toContain('composables/useOrders.ts')
			expect(subDiff.content[0].text).toContain('fetchOrders')

			// Test git worktree (.git is a file, not a directory)
			const wtDir = mkdtempSync(join(tmpdir(), 'katlux-wt-'))
			rmSync(wtDir, { recursive: true, force: true })
			execFileSync('git', ['worktree', 'add', wtDir, '-b', 'wt-branch'], { cwd: repoDir, stdio: 'ignore' })
			try {
				setTestServerRoot(wtDir)
				const wtSubApp = join(wtDir, 'apps/web')
				const wtMeta = getGitRepoMetadata(wtSubApp)
				expect(wtMeta.isRepo).toBe(true)
				expect(wtMeta.headSha).toMatch(/^[0-9a-f]{40}$/)

				writeFileSync(
					join(wtSubApp, 'composables/useOrders.ts'),
					'export function fetchOrders(limit: number) {\n  return [limit]\n}\n'
				)
				const wtDiff = await handleInspectProject({ scope: 'diff', cwd: wtSubApp })
				expect(wtDiff.isError).toBeFalsy()
				expect(wtDiff.content[0].text).toContain('signature changed')
			} finally {
				execFileSync('git', ['worktree', 'remove', '--force', wtDir], { cwd: repoDir, stdio: 'ignore' })
			}
		})

		it('rejects a crafted .git pointer file targeting an external git directory outside the pinned root', () => {
			const externalRepo = mkdtempSync(join(tmpdir(), 'katlux-ext-gitdir-'))
			try {
				initGitRepo(externalRepo)
				createMinimalNuxtRepo(repoDir, false)
				writeFileSync(join(repoDir, '.git'), `gitdir: ${join(externalRepo, '.git')}\n`)

				const execSpy = vi.spyOn(gitExecHooks, 'execFileSync')
				const res = runGit(repoDir, ['status'])
				expect(res.ok).toBe(false)
				expect(res.reason).toBe('error')
				expect(res.errorMessage).toContain('Security Error:')
				expect(res.errorMessage).toContain('outside the pinned workspace root')
				expect(execSpy).not.toHaveBeenCalled()
			} finally {
				rmSync(externalRepo, { recursive: true, force: true })
			}
		})
	})
})
