/**
 * Fast zero-dependency scanner for Katlux DataProvider declarations, options, API url calls, and deprecations.
 */

import providersManifest from '../../data/providers.manifest.json' with { type: 'json' }
import { redactProviderOptions } from '../redact.js'
import type { IProviderFact, TConfidence } from '../types.js'

// Known Katlux provider classes from manifest
const KNOWN_PROVIDER_CLASSES = new Set<string>(Object.keys(providersManifest))

/**
 * Parses simple JS/TS object literal into a key-value record for options summary.
 */
function parseOptionsObject(rawOptions: string): Record<string, any> {
	const result: Record<string, any> = {}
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

	// 2. Extract provider instantiations: const ordersProvider = new CAPIFlatServerDataProvider(...)
	// Matches: (const|let|var|this\.)?name = new C*DataProvider<GenericType>(
	const providerHeadRegex = /(?:(?:const|let|var)\s+)?([a-zA-Z0-9_$]+)\s*=\s*(?:shallowRef\s*<\s*[^>]*>\s*\(\s*)?new\s+(C[A-Z][a-zA-Z0-9]*(?:DataProvider|EncryptionProvider|Cipher))\s*(?:<([^>]+)>)?\s*\(/g
	let provMatch: RegExpExecArray | null

	while ((provMatch = providerHeadRegex.exec(content)) !== null) {
		const varName = provMatch[1]
		const className = provMatch[2]
		const genericType = provMatch[3]?.trim()

		// Walk balanced parentheses from the opening '(' at the end of provMatch[0]
		const argsStart = provMatch.index + provMatch[0].length
		let parenDepth = 1
		let inQuote: string | null = null
		let argsEnd = content.length
		for (let i = argsStart; i < content.length; i++) {
			const ch = content[i]
			const prev = i > 0 ? content[i - 1] : ''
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
		const rawArgs = content.slice(argsStart, argsEnd)

		// Calculate line numbers
		const startOffset = provMatch.index
		const lineStart = content.slice(0, startOffset).split('\n').length
		const lineEnd = content.slice(0, argsEnd + 1).split('\n').length

		// Parse and redact options
		let parsedOpts: Record<string, any> | undefined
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
		const setApiMatch = content.match(setApiRegex)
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
			const dynMatch = content.match(dynApiRegex)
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

