/**
 * On-demand git history helper for `scope: 'slice'` (`includeGit: true`).
 */

import { isDenylistedPath } from '../../utils/pathConfinement.js'
import { runGit } from '../../introspection/git/runGit.js'

export { runGit }

export function getGitHistory(root: string, relPath: string): string[] {
	if (!relPath || isDenylistedPath(relPath) || relPath.startsWith('-')) {
		return []
	}
	const res = runGit(root, [
		'log',
		'-n',
		'3',
		'--oneline',
		'--end-of-options',
		'--',
		relPath
	])
	if (!res.ok || !res.stdout) {
		return []
	}
	return res.stdout.trim().split('\n').filter(Boolean)
}

