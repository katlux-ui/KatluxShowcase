/**
 * Fast zero-dependency scanner for Katlux DataProvider declarations, options, API url calls, and deprecations.
 */

import { redactProviderOptions, type IProviderFact, type TConfidence } from '@katlux/mcp-core'

/**
 * Parses simple JS/TS object literal into a key-value record for options summary.
 */
function parseOptionsObject(rawOptions: string): Record<string, unknown> {
	const result: Record<string, unknown> = {}
	if (!rawOptions || !rawOptions.trim().startsWith('{')) return result

	// Match key: value pairs inside outer braces
	const propRegex = /([a-zA-Z0-9_$]+)\s*:\s*(?:['"`]([^'"`]*)['"`]|([a-zA-Z0-9_$.]+)|\{([^}]+)\})/g
	let match: RegExpExecArray | null

	while ((match = propRegex.exec(rawOptions)) !== null) {
		const key = match[1]
		const stringVal = match[2]
		const idVal = match[3]
		const nestedVal = match[4]

		if (stringVal !== undefined) {
			result[key] = stringVal
		} else if (idVal !== undefined) {
			if (idVal === 'true') result[key] = true
			else if (idVal === 'false') result[key] = false
			else if (!isNaN(Number(idVal))) result[key] = Number(idVal)
			else result[key] = idVal
		} else if (nestedVal !== undefined) {
			result[key] = parseOptionsObject(`{${nestedVal}}`)
		}
	}

	return result
}

/**
 * Replaces JS/TS line and block comments with spaces while preserving newlines
 * and string literals so line/column offsets stay identical.
 */
function stripCommentsPreservingLines(code: string): string {
	const out: string[] = []
	let inQuote: string | null = null
	for (let i = 0; i < code.length; i++) {
		const ch = code[i]
		const next = code[i + 1]

		if (inQuote) {
			out.push(ch)
			if (ch === '\\' && i + 1 < code.length) {
				out.push(next)
				i++
			} else if (ch === inQuote) {
				inQuote = null
			}
			continue
		}

		if (ch === '"' || ch === "'" || ch === '`') {
			inQuote = ch
			out.push(ch)
			continue
		}

		if (ch === '/' && next === '/') {
			out.push(' ', ' ')
			i += 2
			while (i < code.length && code[i] !== '\n') {
				out.push(' ')
				i++
			}
			if (i < code.length && code[i] === '\n') {
				out.push('\n')
			}
			continue
		}

		if (ch === '/' && next === '*') {
			out.push(' ', ' ')
			i += 2
			while (i < code.length) {
				if (code[i] === '*' && code[i + 1] === '/') {
					out.push(' ', ' ')
					i++
					break
				}
				out.push(code[i] === '\n' ? '\n' : ' ')
				i++
			}
			continue
		}

		out.push(ch)
	}
	return out.join('')
}

/**
 * Analyzes source code for provider instantiations, setAPIUrl calls, and deprecations.
 */
export function analyzeProviders(
	relPath: string,
	rawContent: string
): {
	providers: IProviderFact[]
	deprecatedSymbols: Map<string, string>
} {
	const providers: IProviderFact[] = []
	const deprecatedSymbols = new Map<string, string>()

	// For .vue SFCs, blank out <template> and <style> blocks (preserving newlines)
	// so example code inside <CodeBlock> templates is never extracted as real providers.
	const content = relPath.endsWith('.vue')
		? rawContent
				.replace(/<template[\s\S]*?<\/template>/g, m => m.replace(/[^\n]/g, ' '))
				.replace(/<style[\s\S]*?<\/style>/g, m => m.replace(/[^\n]/g, ' '))
		: rawContent

	// 1. Extract JSDoc /** @deprecated <reason> */ annotations
	const jsDocRegex = /\/\*\*\s*([\s\S]*?)\*\/\s*(?:export\s+)?(?:default\s+)?(?:class|function|const|let|var)\s+([a-zA-Z0-9_$]+)/g
	let jsDocMatch: RegExpExecArray | null

	while ((jsDocMatch = jsDocRegex.exec(content)) !== null) {
		const commentBody = jsDocMatch[1]
		const symbolName = jsDocMatch[2]
		const depMatch = commentBody.match(/@deprecated(?:\s+([^\n*]+))?/)
		if (depMatch) {
			const reason = depMatch[1]?.trim() || 'This symbol is deprecated.'
			deprecatedSymbols.set(symbolName, reason)
		}
	}

	// 2. Extract provider instantiations from comment-stripped code so commented-out examples never match
	const codeOnlyContent = stripCommentsPreservingLines(content)
	// Matches: (const|let|var|this\.)?name = new C*DataProvider<GenericType>(
	const providerHeadRegex = /(?:(?:const|let|var)\s+)?([a-zA-Z0-9_$]+)\s*=\s*(?:shallowRef\s*<\s*[^>]*>\s*\(\s*)?new\s+(C[A-Z][a-zA-Z0-9]*(?:DataProvider|EncryptionProvider|Cipher))\s*(?:<([^>]+)>)?\s*\(/g
	let provMatch: RegExpExecArray | null

	while ((provMatch = providerHeadRegex.exec(codeOnlyContent)) !== null) {
		const varName = provMatch[1]
		const className = provMatch[2]
		const genericType = provMatch[3]?.trim()

		// Walk balanced parentheses from the opening '(' at the end of provMatch[0]
		const argsStart = provMatch.index + provMatch[0].length
		let parenDepth = 1
		let inQuote: string | null = null
		let argsEnd = codeOnlyContent.length
		for (let i = argsStart; i < codeOnlyContent.length; i++) {
			const ch = codeOnlyContent[i]
			const prev = i > 0 ? codeOnlyContent[i - 1] : ''
			if (inQuote) {
				if (ch === inQuote && prev !== '\\') inQuote = null
				continue
			}
			if (ch === '"' || ch === "'" || ch === '`') {
				inQuote = ch
				continue
			}
			if (ch === '(') parenDepth++
			else if (ch === ')') {
				parenDepth--
				if (parenDepth === 0) {
					argsEnd = i
					break
				}
			}
		}
		const rawArgs = codeOnlyContent.slice(argsStart, argsEnd)

		// Calculate line numbers
		const startOffset = provMatch.index
		const lineStart = codeOnlyContent.slice(0, startOffset).split('\n').length
		const lineEnd = codeOnlyContent.slice(0, argsEnd + 1).split('\n').length

		// Parse and redact options
		let parsedOpts: Record<string, unknown> | undefined
		const trimmedArgs = rawArgs.trim()
		if (trimmedArgs.startsWith('{')) {
			// Find matching closing brace
			let braceCount = 0
			let endIndex = -1
			for (let i = 0; i < trimmedArgs.length; i++) {
				if (trimmedArgs[i] === '{') braceCount++
				else if (trimmedArgs[i] === '}') {
					braceCount--
					if (braceCount === 0) {
						endIndex = i + 1
						break
					}
				}
			}
			const optsStr = endIndex > 0 ? trimmedArgs.slice(0, endIndex) : trimmedArgs
			parsedOpts = redactProviderOptions(parseOptionsObject(optsStr))
		}

		// Check for inline apiUrl option
		let apiUrlInfo: { url: string; confidence: TConfidence; candidates?: string[] } | undefined
		if (parsedOpts && parsedOpts.apiUrl) {
			apiUrlInfo = {
				url: String(parsedOpts.apiUrl),
				confidence: 'resolved'
			}
		}

		// Look for setAPIUrl calls on this provider variable: e.g. ordersProvider.setAPIUrl('/api/orders')
		const setApiRegex = new RegExp(`\\b${varName}\\.setAPIUrl\\s*\\(\\s*(['"\`])([^'"\`]+)\\1\\s*\\)`)
		const setApiMatch = codeOnlyContent.match(setApiRegex)
		if (setApiMatch) {
			const quote = setApiMatch[1]
			const urlVal = setApiMatch[2]
			if (quote === '`' && urlVal.includes('${')) {
				apiUrlInfo = {
					url: urlVal,
					confidence: 'dynamic'
				}
			} else {
				apiUrlInfo = {
					url: urlVal,
					confidence: 'resolved'
				}
			}
		} else {
			// Look for dynamic setAPIUrl with variable: ordersProvider.setAPIUrl(dynamicUrl)
			const dynApiRegex = new RegExp(`\\b${varName}\\.setAPIUrl\\s*\\(\\s*([a-zA-Z0-9_$.]+)\\s*\\)`)
			const dynMatch = codeOnlyContent.match(dynApiRegex)
			if (dynMatch && !setApiMatch) {
				apiUrlInfo = {
					url: `<dynamic:${dynMatch[1]}>`,
					confidence: 'dynamic'
				}
			}
		}

		const isDeprecated = deprecatedSymbols.has(varName) || deprecatedSymbols.has(className)

		providers.push({
			name: varName,
			type: className,
			genericType,
			options: parsedOpts,
			lineStart,
			lineEnd,
			apiUrl: apiUrlInfo,
			deprecated: isDeprecated ? (deprecatedSymbols.get(varName) || deprecatedSymbols.get(className)) : undefined
		})
	}

	return {
		providers,
		deprecatedSymbols
	}
}

