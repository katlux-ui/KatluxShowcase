/**
 * Hardened read-only git command execution for on-demand inspect_project history.
 */

import { execFileSync } from 'node:child_process'

const GIT_SAFE_PREFIX_ARGS = [
	'-c',
	'core.fsmonitor=false',
	'-c',
	'core.hooksPath=/dev/null',
	'-c',
	'diff.external=',
	'--no-pager'
]

/**
 * Executes a read-only git subcommand with repo-local fsmonitor, hooks,
 * external diff drivers, and pager disabled.
 */
export function runGit(root: string, subcommand: string, args: string[], timeoutMs: number = 2000): string {
	return execFileSync('git', [...GIT_SAFE_PREFIX_ARGS, subcommand, ...args], {
		cwd: root,
		timeout: timeoutMs,
		encoding: 'utf-8',
		stdio: ['ignore', 'pipe', 'ignore']
	})
}

/**
 * Executes fast, hardened git log for a given file.
 */
export function getGitHistory(root: string, relPath: string): string[] {
	try {
		const out = runGit(root, 'log', [
			'--no-ext-diff',
			'--no-textconv',
			'-n',
			'3',
			'--oneline',
			'--end-of-options',
			'--',
			relPath
		])
		return out.trim().split('\n').filter(Boolean)
	} catch {
		return []
	}
}

