import { antigravityAdapter } from './antigravityAdapter.mjs'
import { claudeCodeAdapter } from './claudeCodeAdapter.mjs'
import { codexAdapter } from './codexAdapter.mjs'
import { cursorAdapter } from './cursorAdapter.mjs'

const ADAPTERS = {
	antigravity: antigravityAdapter,
	'claude-code': claudeCodeAdapter,
	claude: claudeCodeAdapter,
	cursor: cursorAdapter,
	codex: codexAdapter
}

export const SUPPORTED_IDES = ['antigravity', 'claude-code', 'cursor', 'codex']

/**
 * Resolves an IDE transcript adapter by name (defaults to `antigravity`).
 * Throws an Error if the requested IDE is not supported.
 */
export function getIdeAdapter(ideName = 'antigravity') {
	const key = String(ideName || 'antigravity').trim().toLowerCase()
	const adapter = ADAPTERS[key]
	if (!adapter) {
		throw new Error(`Unsupported IDE "${ideName}". Supported IDEs: ${SUPPORTED_IDES.join(', ')}`)
	}
	return adapter
}

export { antigravityAdapter, claudeCodeAdapter, cursorAdapter, codexAdapter }

