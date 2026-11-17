/**
 * Lightweight, zero-dependency .gitignore parser and matcher.
 */

export interface IGitIgnoreRule {
	regex: RegExp
	negated: boolean
	dirOnly: boolean
	baseDir: string
}

/**
 * Converts a single gitignore line into a compiled rule object or null if comment/blank.
 */
export function parseGitIgnoreLine(line: string, baseDir: string = ''): IGitIgnoreRule | null {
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

	const anchored = trimmed.startsWith('/') || trimmed.includes('/')
	if (trimmed.startsWith('/')) {
		trimmed = trimmed.slice(1)
	}

	let regexStr = ''
	let i = 0
	while (i < trimmed.length) {
		const char = trimmed[i]
		if (char === '*' && trimmed[i + 1] === '*') {
			if (trimmed[i + 2] === '/') {
				regexStr += '(?:.+/)?'
				i += 3
				continue
			} else {
				regexStr += '.*'
				i += 2
				continue
			}
		} else if (char === '*') {
			regexStr += '[^/]*'
			i++
		} else if (char === '?') {
			regexStr += '[^/]'
			i++
		} else if (['.', '+', '^', '$', '(', ')', '[', ']', '{', '}', '|', '\\'].includes(char)) {
			regexStr += '\\' + char
			i++
		} else {
			regexStr += char
			i++
		}
	}

	const normBase = baseDir.replace(/\\/g, '/').replace(/^\/|\/$/g, '')

	let finalPattern = ''
	if (anchored) {
		if (normBase) {
			finalPattern = `^${escapeRegex(normBase)}/${regexStr}(?:/.*)?$`
		} else {
			finalPattern = `^${regexStr}(?:/.*)?$`
		}
	} else {
		if (normBase) {
			finalPattern = `^${escapeRegex(normBase)}/(?:.+/)?${regexStr}(?:/.*)?$`
		} else {
			finalPattern = `(?:^|/)${regexStr}(?:/.*)?$`
		}
	}

	return {
		regex: new RegExp(finalPattern),
		negated,
		dirOnly,
		baseDir: normBase
	}
}

function escapeRegex(str: string): string {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export class GitIgnoreMatcher {
	private rules: IGitIgnoreRule[] = []

	public addGitIgnore(content: string, baseDir: string = ''): void {
		const lines = content.split(/\r?\n/)
		for (const line of lines) {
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
			if (rule.regex.test(normalized)) {
				ignored = !rule.negated
			}
		}

		return ignored
	}
}

