/**
 * Extracts Nuxt auto-imported composable/store calls (use*) and Vue provide/inject
 * dependency calls from <script> blocks and .ts/.js modules.
 */

import { blankNonScriptSfcBlocks } from './sfcSections.js'
import { maskCommentsAndLiterals } from './typeAnalyzer/masking.js'
import { extractFirstCallArgument, maskCommentsAndTrackStrings, readQuotedString } from './i18nAnalyzer.js'
import type { IProvideInjectFact } from '@katlux/mcp-core/types'

function lineNumberAt(content: string, offset: number): number {
	let line = 1
	for (let i = 0; i < offset && i < content.length; i++) {
		if (content.charCodeAt(i) === 10) line++
	}
	return line
}

export function analyzeVueCompositionCalls(
	relPath: string,
	content: string,
	importedLocals: Set<string>,
	declaredLocals: Set<string>
): {
	autoImportedCalls: string[]
	provides: IProvideInjectFact[]
	injects: IProvideInjectFact[]
} {
	const scriptOnly = relPath.endsWith('.vue') ? blankNonScriptSfcBlocks(content) : content
	const autoImportedSet = new Set<string>()
	const provides: IProvideInjectFact[] = []
	const injects: IProvideInjectFact[] = []

	// 1. Extract un-imported use* calls (safe against comments and string literals)
	if (scriptOnly.includes('use')) {
		const fullyMasked = maskCommentsAndLiterals(scriptOnly)
		const useRe = /(?<![.\w$])(use[A-Z][a-zA-Z0-9_]*)\s*(?:<[^;{}\n]*>)?\s*\(/g
		let m: RegExpExecArray | null
		while ((m = useRe.exec(fullyMasked)) !== null) {
			const callName = m[1]
			const before = fullyMasked.slice(Math.max(0, m.index - 24), m.index)
			if (/\b(?:function|const|let|var)\s+$/.test(before)) continue
			if (importedLocals.has(callName) || declaredLocals.has(callName)) continue
			autoImportedSet.add(callName)
		}
	}

	// 2. Extract provide(key, ...) and inject(key, ...)
	if (scriptOnly.includes('provide') || scriptOnly.includes('inject')) {
		const { masked, inString } = maskCommentsAndTrackStrings(scriptOnly)
		const piRe = /(?<![.\w$])(provide|inject)\s*(?:<[^;{}\n]*>)?\s*\(/g
		let m: RegExpExecArray | null
		while ((m = piRe.exec(masked)) !== null) {
			if (inString[m.index] === 1) continue
			const before = masked.slice(Math.max(0, m.index - 24), m.index)
			if (/\b(?:function|const|let|var)\s+$/.test(before)) continue

			const kind = m[1] as 'provide' | 'inject'
			const openParenIdx = m.index + m[0].length - 1
			const argRes = extractFirstCallArgument(masked, openParenIdx)
			if (!argRes || !argRes.raw) continue

			const rawArg = argRes.raw
			const line = lineNumberAt(scriptOnly, m.index)

			const isQuoted =
				/^'([^'\\]|\\.)*'$/.test(rawArg) ||
				/^"([^"\\]|\\.)*"$/.test(rawArg) ||
				/^`([^`\\$]|\\.)*`$/.test(rawArg)

			if (isQuoted) {
				const key = readQuotedString(rawArg, 0).value
				if (key) {
					const fact: IProvideInjectFact = { key, line, isSymbol: false }
					if (kind === 'provide') provides.push(fact)
					else injects.push(fact)
				}
			} else if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(rawArg)) {
				const fact: IProvideInjectFact = { key: rawArg, line, isSymbol: true }
				if (kind === 'provide') provides.push(fact)
				else injects.push(fact)
			}
		}
	}

	return {
		autoImportedCalls: Array.from(autoImportedSet),
		provides,
		injects
	}
}

