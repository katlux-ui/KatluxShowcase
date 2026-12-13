/**
 * Lightweight, zero-dependency, ReDoS-safe .gitignore parser and matcher.
 * Uses a deterministic O(P * S) dynamic-programming glob matcher instead of
 * backtracking RegExp compilation so hostile wildcard patterns cannot hang.
 */

export const MAX_GITIGNORE_LINE_LENGTH = 1024
export const MAX_GITIGNORE_RULES = 5000
export const MAX_GITIGNORE_CONTENT_LENGTH = 256 * 1024
const MAX_GITIGNORE_PATH_LENGTH = 4096

type TGlobToken =
	| { kind: 'globstar_dir' }
	| { kind: 'globstar' }
	| { kind: 'star' }
	| { kind: 'qmark' }
	| { kind: 'literal'; code: number }

export interface IGitIgnoreRule {
	matches: (normalizedPath: string) => boolean
	negated: boolean
	dirOnly: boolean
	baseDir: string
}

function tokenizeGlobPattern(pattern: string): TGlobToken[] {
	const tokens: TGlobToken[] = []
	let i = 0

	while (i < pattern.length) {
		const ch = pattern[i]
		if (ch === '*' && pattern[i + 1] === '*') {
			// Consume any extra consecutive '*' characters (e.g. '***' -> '**')
			let end = i + 2
			while (end < pattern.length && pattern[end] === '*') end++

			if (pattern[end] === '/') {
				// Collapse consecutive '**/' into a single globstar_dir token
				const prev = tokens[tokens.length - 1]
				if (!prev || prev.kind !== 'globstar_dir') {
					tokens.push({ kind: 'globstar_dir' })
				}
				i = end + 1
			} else {
				const prev = tokens[tokens.length - 1]
				if (!prev || prev.kind !== 'globstar') {
					tokens.push({ kind: 'globstar' })
				}
				i = end
			}
			continue
		}

		if (ch === '*') {
			const prev = tokens[tokens.length - 1]
			if (!prev || (prev.kind !== 'star' && prev.kind !== 'globstar')) {
				tokens.push({ kind: 'star' })
			}
			i++
			continue
		}

		if (ch === '?') {
			tokens.push({ kind: 'qmark' })
			i++
			continue
		}

		tokens.push({ kind: 'literal', code: ch.charCodeAt(0) })
		i++
	}

	return tokens
}

/**
 * Deterministic O(tokens.length * text.length) glob matcher.
 * Accepts if the pattern matches `text` completely OR matches a slash-delimited
 * directory prefix of `text` (matching gitignore's `(?:/.*)?$` semantics).
 */
function matchGlobTokens(tokens: TGlobToken[], text: string, anchored: boolean): boolean {
	const len = text.length
	if (len > MAX_GITIGNORE_PATH_LENGTH) {
		return false
	}

	let prev = new Uint8Array(len + 1)
	if (anchored) {
		prev[0] = 1
	} else {
		prev[0] = 1
		for (let j = 1; j <= len; j++) {
			if (text.charCodeAt(j - 1) === 47) {
				prev[j] = 1
			}
		}
	}

	for (let t = 0; t < tokens.length; t++) {
		const tok = tokens[t]
		const curr = new Uint8Array(len + 1)
		let anyReachable = false

		if (tok.kind === 'globstar') {
			let first = -1
			for (let j = 0; j <= len; j++) {
				if (prev[j] === 1) {
					first = j
					break
				}
			}
			if (first !== -1) {
				curr.fill(1, first)
				anyReachable = true
			}
		} else if (tok.kind === 'globstar_dir') {
			let first = -1
			for (let j = 0; j <= len; j++) {
				if (prev[j] === 1) {
					curr[j] = 1
					anyReachable = true
					if (first === -1) first = j
				}
			}
			if (first !== -1) {
				for (let k = first + 1; k <= len; k++) {
					if (text.charCodeAt(k - 1) === 47) {
						curr[k] = 1
						anyReachable = true
					}
				}
			}
		} else if (tok.kind === 'star') {
			let active = false
			for (let j = 0; j <= len; j++) {
				if (prev[j] === 1) active = true
				if (active) {
					curr[j] = 1
					anyReachable = true
				}
				if (j < len && text.charCodeAt(j) === 47) {
					active = false
				}
			}
		} else if (tok.kind === 'qmark') {
			for (let j = 0; j < len; j++) {
				if (prev[j] === 1 && text.charCodeAt(j) !== 47) {
					curr[j + 1] = 1
					anyReachable = true
				}
			}
		} else {
			const expected = tok.code
			for (let j = 0; j < len; j++) {
				if (prev[j] === 1 && text.charCodeAt(j) === expected) {
					curr[j + 1] = 1
					anyReachable = true
				}
			}
		}

		if (!anyReachable) {
			return false
		}
		prev = curr
	}

	if (prev[len] === 1) {
		return true
	}
	for (let j = 0; j < len; j++) {
		if (prev[j] === 1 && text.charCodeAt(j) === 47) {
			return true
		}
	}
	return false
}

/**
 * Converts a single gitignore line into a compiled rule object or null if comment/blank/oversized.
 */
export function parseGitIgnoreLine(line: string, baseDir: string = ''): IGitIgnoreRule | null {
	if (line.length > MAX_GITIGNORE_LINE_LENGTH) {
		return null
	}

	let trimmed = line.trim()
	if (!trimmed || trimmed.startsWith('#')) {
		return null
	}

	const negated = trimmed.startsWith('!')
	if (negated) {
		trimmed = trimmed.slice(1).trim()
	}

	if (!trimmed) {
		return null
	}

	const dirOnly = trimmed.endsWith('/')
	if (dirOnly) {
		trimmed = trimmed.slice(0, -1)
	}

	if (!trimmed) {
		return null
	}

	const anchored = trimmed.startsWith('/') || trimmed.includes('/')
	if (trimmed.startsWith('/')) {
		trimmed = trimmed.slice(1)
	}

	const tokens = tokenizeGlobPattern(trimmed)
	const normBase = baseDir.replace(/\\/g, '/').replace(/^\/|\/$/g, '')
	const basePrefix = normBase ? `${normBase}/` : ''

	return {
		matches: (normalizedPath: string): boolean => {
			if (basePrefix) {
				if (!normalizedPath.startsWith(basePrefix)) {
					return false
				}
				return matchGlobTokens(tokens, normalizedPath.slice(basePrefix.length), anchored)
			}
			return matchGlobTokens(tokens, normalizedPath, anchored)
		},
		negated,
		dirOnly,
		baseDir: normBase
	}
}

export class GitIgnoreMatcher {
	private rules: IGitIgnoreRule[] = []

	public addGitIgnore(content: string, baseDir: string = ''): void {
		const bounded =
			content.length > MAX_GITIGNORE_CONTENT_LENGTH
				? content.slice(0, MAX_GITIGNORE_CONTENT_LENGTH)
				: content
		const lines = bounded.split(/\r?\n/)
		for (const line of lines) {
			if (this.rules.length >= MAX_GITIGNORE_RULES) {
				break
			}
			const rule = parseGitIgnoreLine(line, baseDir)
			if (rule) {
				this.rules.push(rule)
			}
		}
	}

	public isIgnored(relPath: string, isDirectory: boolean): boolean {
		const normalized = relPath.replace(/\\/g, '/').replace(/^\/|\/$/g, '')
		let ignored = false

		for (const rule of this.rules) {
			if (rule.dirOnly && !isDirectory) {
				continue
			}
			if (rule.matches(normalized)) {
				ignored = !rule.negated
			}
		}

		return ignored
	}
}

