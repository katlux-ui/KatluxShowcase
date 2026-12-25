/**
 * Fast zero-dependency scanner for project TypeScript/JavaScript types,
 * interfaces, classes, enums, members, and JSDoc @deprecated annotations.
 */

import type { ITypeFact, IProjectMember } from '@katlux/mcp-core/types'
import { blankNonScriptSfcBlocks } from './sfcSections.js'
import {
	extractLeadingJsDoc,
	findBalancedClose,
	findFunctionReturnAndBody,
	formatSignature,
	maskCommentsAndLiterals
} from './typeAnalyzer/masking.js'
import {
	extractClassMembers,
	extractEnumMembers,
	extractInterfaceMembers
} from './typeAnalyzer/memberExtractors.js'

function skipGenericAngleArgs(maskedContent: string, angleStart: number): number {
	if (maskedContent[angleStart] !== '<') return angleStart
	let depth = 1
	let i = angleStart + 1
	while (i < maskedContent.length && depth > 0) {
		const ch = maskedContent[i]
		if (ch === '=' && maskedContent[i + 1] === '>') {
			i += 2
			continue
		}
		if (ch === '<') depth++
		else if (ch === '>') depth--
		i++
	}
	return depth === 0 ? i : -1
}

function skipConstTypeAnnotation(maskedContent: string, afterNameIdx: number): number {
	let i = afterNameIdx
	while (i < maskedContent.length && /\s/.test(maskedContent[i])) i++
	if (maskedContent[i] === '=') return i + 1
	if (maskedContent[i] !== ':') return -1
	i++
	let angleDepth = 0
	let parenDepth = 0
	let bracketDepth = 0
	let braceDepth = 0
	while (i < maskedContent.length) {
		const ch = maskedContent[i]
		if (ch === '=' && maskedContent[i + 1] === '>') {
			i += 2
			continue
		}
		if (ch === '<') angleDepth++
		else if (ch === '>' && angleDepth > 0) angleDepth--
		else if (ch === '(') parenDepth++
		else if (ch === ')' && parenDepth > 0) parenDepth--
		else if (ch === '[') bracketDepth++
		else if (ch === ']' && bracketDepth > 0) bracketDepth--
		else if (ch === '{') braceDepth++
		else if (ch === '}' && braceDepth > 0) braceDepth--
		else if (ch === '=' && angleDepth === 0 && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
			return i + 1
		} else if (ch === ';' && angleDepth === 0 && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
			return -1
		}
		i++
	}
	return -1
}

function extractFirstArg(maskedContent: string, cleanContent: string, parenStart: number, parenEnd: number): string {
	let parenDepth = 0
	let bracketDepth = 0
	let braceDepth = 0
	let splitIdx = parenEnd
	for (let i = parenStart + 1; i < parenEnd; i++) {
		const ch = maskedContent[i]
		if (ch === '(') parenDepth++
		else if (ch === ')' && parenDepth > 0) parenDepth--
		else if (ch === '[') bracketDepth++
		else if (ch === ']' && bracketDepth > 0) bracketDepth--
		else if (ch === '{') braceDepth++
		else if (ch === '}' && braceDepth > 0) braceDepth--
		else if (ch === ',' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
			splitIdx = i
			break
		}
	}
	const raw = cleanContent.slice(parenStart + 1, splitIdx).replace(/\s+/g, ' ').trim()
	return raw.length > 60 ? `${raw.slice(0, 57)}...` : raw
}

function createTopLevelChecker(maskedContent: string): (offset: number) => boolean {
	let pos = 0
	let braceDepth = 0
	let parenDepth = 0
	return (offset: number) => {
		while (pos < offset && pos < maskedContent.length) {
			const ch = maskedContent[pos]
			if (ch === '{') braceDepth++
			else if (ch === '}' && braceDepth > 0) braceDepth--
			else if (ch === '(') parenDepth++
			else if (ch === ')' && parenDepth > 0) parenDepth--
			pos++
		}
		return braceDepth === 0 && parenDepth === 0
	}
}

export function analyzeTypesAndClasses(
	relPath: string,
	content: string,
	options?: { deadlineMs?: number }
): { types: ITypeFact[] } {
	const deadlineMs = options?.deadlineMs
	const isTimedOut = (): boolean => deadlineMs !== undefined && Date.now() >= deadlineMs
	const types: ITypeFact[] = []

	if (isTimedOut()) {
		return { types }
	}

	const cleanContent = relPath.endsWith('.vue') ? blankNonScriptSfcBlocks(content) : content

	if (
		!cleanContent.includes('interface ') &&
		!cleanContent.includes('class ') &&
		!cleanContent.includes('type ') &&
		!cleanContent.includes('enum ') &&
		!cleanContent.includes('function') &&
		!cleanContent.includes('=>') &&
		!cleanContent.includes('computed') &&
		!cleanContent.includes('watch')
	) {
		return { types }
	}

	const maskedContent = maskCommentsAndLiterals(cleanContent)
	const occupiedRanges: Array<{ start: number; end: number }> = []
	const isInsideOccupied = (offset: number) =>
		occupiedRanges.some(r => offset >= r.start && offset <= r.end)

	const interfaceRegex = /(?:export\s+)?interface\s+([a-zA-Z0-9_$]+)(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?\s*\{/g
	let im: RegExpExecArray | null

	while ((im = interfaceRegex.exec(maskedContent)) !== null) {
		if (isTimedOut()) return { types }
		if (isInsideOccupied(im.index)) continue

		const name = im[1]
		const bodyStart = im.index + im[0].length - 1
		const bodyEnd = findBalancedClose(maskedContent, bodyStart, '{', '}')
		if (bodyEnd === -1) continue

		const body = cleanContent.slice(bodyStart + 1, bodyEnd)
		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, im.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + cleanContent.slice(startOffset, bodyEnd + 1).split('\n').length - 1
		interfaceRegex.lastIndex = bodyEnd + 1
		occupiedRanges.push({ start: startOffset, end: bodyEnd })

		types.push({
			name,
			kind: 'interface',
			lineStart,
			lineEnd,
			deprecated,
			members: extractInterfaceMembers(body)
		})
	}

	const classRegex = /(?:export\s+)?(?:abstract\s+)?class\s+([a-zA-Z0-9_$]+)(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?(?:\s+implements\s+[^{]+)?\s*\{/g
	let cm: RegExpExecArray | null

	while ((cm = classRegex.exec(maskedContent)) !== null) {
		if (isTimedOut()) return { types }
		if (isInsideOccupied(cm.index)) continue

		const name = cm[1]
		const bodyStart = cm.index + cm[0].length - 1
		const bodyEnd = findBalancedClose(maskedContent, bodyStart, '{', '}')
		if (bodyEnd === -1) continue

		const body = cleanContent.slice(bodyStart + 1, bodyEnd)
		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, cm.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + cleanContent.slice(startOffset, bodyEnd + 1).split('\n').length - 1
		classRegex.lastIndex = bodyEnd + 1
		occupiedRanges.push({ start: startOffset, end: bodyEnd })

		types.push({
			name,
			kind: 'class',
			lineStart,
			lineEnd,
			deprecated,
			members: extractClassMembers(body, cleanContent, bodyStart + 1)
		})
	}

	const typeRegex = /(?:export\s+)?type\s+([a-zA-Z0-9_$]+)(?:<[^>]+>)?\s*=\s*([^;\n]+(?:\{[\s\S]*?\}|[^;\n]+));?/g
	let tm: RegExpExecArray | null

	while ((tm = typeRegex.exec(maskedContent)) !== null) {
		if (isInsideOccupied(tm.index)) continue

		const name = tm[1]
		const eqIdx = tm[0].indexOf('=')
		const definition = cleanContent
			.slice(tm.index + eqIdx + 1, tm.index + tm[0].length)
			.replace(/;$/, '')
			.trim()

		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, tm.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, tm.index + tm[0].length).split('\n').length
		occupiedRanges.push({ start: startOffset, end: tm.index + tm[0].length })

		let members: IProjectMember[] | undefined
		if (definition.startsWith('{') && definition.endsWith('}')) {
			members = extractInterfaceMembers(definition.slice(1, -1))
		}

		types.push({
			name,
			kind: 'type',
			lineStart,
			lineEnd,
			deprecated,
			members: members && members.length > 0 ? members : undefined
		})
	}

	const enumRegex = /(?:export\s+)?(?:const\s+)?enum\s+([a-zA-Z0-9_$]+)\s*\{([\s\S]*?)\}/g
	let em: RegExpExecArray | null

	while ((em = enumRegex.exec(maskedContent)) !== null) {
		if (isInsideOccupied(em.index)) continue

		const name = em[1]
		const body = em[2]
		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, em.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, em.index + em[0].length).split('\n').length
		occupiedRanges.push({ start: startOffset, end: em.index + em[0].length })

		types.push({
			name,
			kind: 'enum',
			lineStart,
			lineEnd,
			deprecated,
			members: extractEnumMembers(body)
		})
	}

	const funcDeclRegex = /(?:export\s+)?(?:default\s+)?(?:async\s+)?function(?:\s*\*|\s+)?(?:\s+([a-zA-Z0-9_$]+))?\s*(?:<[^>]+>)?\s*\(/g
	let fm: RegExpExecArray | null

	while ((fm = funcDeclRegex.exec(maskedContent)) !== null) {
		if (isInsideOccupied(fm.index)) continue

		const before = maskedContent.slice(0, fm.index).trimEnd()
		if (before.endsWith('=')) continue

		const isExportDefault = /export\s+default\s+/.test(fm[0])
		if (!fm[1] && !isExportDefault) continue

		const name = fm[1] || 'default'
		const parenStart = fm.index + fm[0].length - 1
		const parenEnd = findBalancedClose(maskedContent, parenStart, '(', ')')
		if (parenEnd === -1) continue

		const args = cleanContent.slice(parenStart + 1, parenEnd)
		const sigAndBody = findFunctionReturnAndBody(maskedContent, cleanContent, parenEnd, false)
		if (!sigAndBody) continue

		const braceStart = sigAndBody.bodyOpenIndex
		const braceEnd = findBalancedClose(maskedContent, braceStart, '{', '}')
		if (braceEnd === -1) continue

		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, fm.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, braceEnd + 1).split('\n').length

		occupiedRanges.push({ start: startOffset, end: braceEnd })
		funcDeclRegex.lastIndex = braceEnd + 1

		types.push({
			name,
			kind: 'function',
			signature: formatSignature(args, sigAndBody.returnType),
			lineStart,
			lineEnd,
			deprecated
		})
	}

	// Extract computed() declarations before general const arrow extraction
	const computedConstRegex = /(?:export\s+)?const\s+([a-zA-Z0-9_$]+)/g
	const isTopLevelComputed = createTopLevelChecker(maskedContent)
	let compMatch: RegExpExecArray | null

	while ((compMatch = computedConstRegex.exec(maskedContent)) !== null) {
		const topLevel = isTopLevelComputed(compMatch.index)
		if (isInsideOccupied(compMatch.index) || !topLevel) continue

		const name = compMatch[1]
		const afterEq = skipConstTypeAnnotation(maskedContent, compMatch.index + compMatch[0].length)
		if (afterEq === -1) continue

		let idx = afterEq
		while (idx < maskedContent.length && /\s/.test(maskedContent[idx])) idx++
		if (!maskedContent.slice(idx).match(/^computed\b/)) continue

		idx += 'computed'.length
		while (idx < maskedContent.length && /\s/.test(maskedContent[idx])) idx++
		if (maskedContent[idx] === '<') {
			idx = skipGenericAngleArgs(maskedContent, idx)
			if (idx === -1) continue
			while (idx < maskedContent.length && /\s/.test(maskedContent[idx])) idx++
		}
		if (maskedContent[idx] !== '(') continue

		const parenEnd = findBalancedClose(maskedContent, idx, '(', ')')
		if (parenEnd === -1) continue

		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, compMatch.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, parenEnd + 1).split('\n').length

		occupiedRanges.push({ start: startOffset, end: parenEnd })
		computedConstRegex.lastIndex = parenEnd + 1

		types.push({
			name,
			kind: 'computed',
			lineStart,
			lineEnd,
			deprecated
		})
	}

	// Extract watch() and watchEffect() declarations at top-level
	const watchRegex = /(?:(?:export\s+)?(?:const|let)\s+([a-zA-Z0-9_$]+)\s*(?::[^=]+)?=\s*)?\b(watch|watchEffect)\s*(?=<|\()/g
	const isTopLevelWatch = createTopLevelChecker(maskedContent)
	let wm: RegExpExecArray | null

	while ((wm = watchRegex.exec(maskedContent)) !== null) {
		const topLevel = isTopLevelWatch(wm.index)
		if (isInsideOccupied(wm.index) || !topLevel) continue
		if (!wm[1] && wm.index > 0 && maskedContent[wm.index - 1] === '.') continue

		const varName = wm[1]
		const watchFn = wm[2]
		let idx = wm.index + wm[0].length
		while (idx < maskedContent.length && /\s/.test(maskedContent[idx])) idx++
		if (maskedContent[idx] === '<') {
			idx = skipGenericAngleArgs(maskedContent, idx)
			if (idx === -1) continue
			while (idx < maskedContent.length && /\s/.test(maskedContent[idx])) idx++
		}
		if (maskedContent[idx] !== '(') continue

		const parenEnd = findBalancedClose(maskedContent, idx, '(', ')')
		if (parenEnd === -1) continue

		const sourceExpr = watchFn === 'watch'
			? extractFirstArg(maskedContent, cleanContent, idx, parenEnd)
			: ''
		const name = varName || (watchFn === 'watch' && sourceExpr ? `watch(${sourceExpr})` : watchFn)
		const signature = sourceExpr ? `(${sourceExpr})` : '()'

		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, wm.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, parenEnd + 1).split('\n').length

		occupiedRanges.push({ start: startOffset, end: parenEnd })
		watchRegex.lastIndex = parenEnd + 1

		types.push({
			name,
			kind: 'watch',
			signature,
			lineStart,
			lineEnd,
			deprecated
		})
	}

	const constDeclRegex = /(?:export\s+)?const\s+([a-zA-Z0-9_$]+)/g
	const isTopLevelConst = createTopLevelChecker(maskedContent)
	let cdm: RegExpExecArray | null

	while ((cdm = constDeclRegex.exec(maskedContent)) !== null) {
		const topLevel = isTopLevelConst(cdm.index)
		if (isInsideOccupied(cdm.index) || !topLevel) continue

		const name = cdm[1]
		const afterEq = skipConstTypeAnnotation(maskedContent, cdm.index + cdm[0].length)
		if (afterEq === -1) continue

		let afterEqIndex = afterEq
		while (afterEqIndex < maskedContent.length && /\s/.test(maskedContent[afterEqIndex])) afterEqIndex++
		if (maskedContent.slice(afterEqIndex).match(/^async\b/)) {
			afterEqIndex += 'async'.length
		}
		const rest = maskedContent.slice(afterEqIndex)
		const trimmedRest = rest.trimStart()
		const leadingSpace = rest.length - trimmedRest.length
		const candidateIndex = afterEqIndex + leadingSpace

		let args: string
		let returnType: string | undefined
		let bodyStartIndex: number
		let isConciseArrow = false

		if (trimmedRest.startsWith('function')) {
			const parenStart = maskedContent.indexOf('(', candidateIndex)
			if (parenStart === -1) continue
			const parenEnd = findBalancedClose(maskedContent, parenStart, '(', ')')
			if (parenEnd === -1) continue
			args = cleanContent.slice(parenStart + 1, parenEnd)
			const sigAndBody = findFunctionReturnAndBody(maskedContent, cleanContent, parenEnd, false)
			if (!sigAndBody) continue
			returnType = sigAndBody.returnType
			bodyStartIndex = sigAndBody.bodyOpenIndex
		} else if (trimmedRest.startsWith('(') || trimmedRest.startsWith('<')) {
			let parenStart = candidateIndex
			if (trimmedRest.startsWith('<')) {
				const afterGeneric = skipGenericAngleArgs(maskedContent, candidateIndex)
				if (afterGeneric === -1) continue
				let pIdx = afterGeneric
				while (pIdx < maskedContent.length && /\s/.test(maskedContent[pIdx])) pIdx++
				if (maskedContent[pIdx] !== '(') continue
				parenStart = pIdx
			}
			const parenEnd = findBalancedClose(maskedContent, parenStart, '(', ')')
			if (parenEnd === -1) continue
			args = cleanContent.slice(parenStart + 1, parenEnd)
			const sigAndBody = findFunctionReturnAndBody(maskedContent, cleanContent, parenEnd, true)
			if (!sigAndBody) continue
			returnType = sigAndBody.returnType
			bodyStartIndex = sigAndBody.bodyOpenIndex
			isConciseArrow = Boolean(sigAndBody.isConciseArrow)
		} else {
			const singleParamMatch = trimmedRest.match(/^([a-zA-Z0-9_$]+)\s*(?::\s*([^=>{\n]+))?\s*=>/)
			if (!singleParamMatch) continue
			args = singleParamMatch[1]
			if (singleParamMatch[2]) returnType = singleParamMatch[2].trim()
			const afterArrow = candidateIndex + singleParamMatch[0].length
			let idx = afterArrow
			while (idx < maskedContent.length && /\s/.test(maskedContent[idx])) idx++
			if (idx >= maskedContent.length) continue
			bodyStartIndex = idx
			isConciseArrow = maskedContent[idx] !== '{'
		}

		if (bodyStartIndex === -1) continue

		let braceEnd: number
		if (!isConciseArrow) {
			braceEnd = findBalancedClose(maskedContent, bodyStartIndex, '{', '}')
		} else {
			const semi = maskedContent.indexOf(';', bodyStartIndex)
			const nl = maskedContent.indexOf('\n', bodyStartIndex)
			if (semi !== -1 && (nl === -1 || semi < nl)) braceEnd = semi
			else if (nl !== -1) braceEnd = nl
			else braceEnd = maskedContent.length - 1
		}

		if (braceEnd === -1) continue

		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, cdm.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, braceEnd + 1).split('\n').length

		occupiedRanges.push({ start: startOffset, end: braceEnd })
		constDeclRegex.lastIndex = braceEnd + 1

		types.push({
			name,
			kind: 'function',
			signature: formatSignature(args, returnType),
			lineStart,
			lineEnd,
			deprecated
		})
	}

	types.sort((a, b) => (a.lineStart ?? 0) - (b.lineStart ?? 0))
	return { types }
}

