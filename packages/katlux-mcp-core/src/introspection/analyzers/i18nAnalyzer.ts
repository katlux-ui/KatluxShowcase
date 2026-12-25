/**
 * i18n locale dictionary indexer and t() / $t() call-site analyzer.
 */

import { basename, join } from 'node:path'
import { readdirSync } from 'node:fs'
import { extractSfcSections } from './sfcSections.js'
import { EXCLUDED_DIRS, isLocaleFilePath } from '../scanner/fileClassifier.js'
import { DEFAULT_WALK_MAX_FILES, DEFAULT_WALK_TIMEOUT_MS } from '../scanner.js'
import { safeReadFile } from '../../utils/pathConfinement.js'
import type {
	IFileRecord,
	II18nCallFact,
	ILocaleKeyFact,
	IWorkspaceI18nLocation,
	IWorkspaceI18nSummary
} from '@katlux/mcp-core/types'

const LOCALE_CODE_RE = /^[a-z]{2}(?:-[a-z]{2}|_[a-z]{2})?$/i

function lineNumberAt(content: string, offset: number): number {
	let line = 1
	for (let i = 0; i < offset && i < content.length; i++) {
		if (content.charCodeAt(i) === 10) line++
	}
	return line
}

function inferLocaleFromPath(relPath: string): string {
	const normalized = relPath.replace(/\\/g, '/')
	const base = basename(normalized)
	const stem = base.replace(/\.(json|ts|js|mjs)$/i, '')
	if (LOCALE_CODE_RE.test(stem)) {
		return stem
	}
	const parts = normalized.split('/')
	for (let i = parts.length - 2; i >= 0; i--) {
		if ((parts[i] === 'locales' || parts[i] === 'i18n') && i + 1 < parts.length - 1) {
			const next = parts[i + 1]
			if (LOCALE_CODE_RE.test(next)) return next
		}
		if (LOCALE_CODE_RE.test(parts[i])) {
			return parts[i]
		}
	}
	return stem || 'default'
}

function skipWsAndComments(content: string, idx: number, isJson: boolean): number {
	let i = idx
	while (i < content.length) {
		const ch = content[i]
		if (/\s/.test(ch)) {
			i++
			continue
		}
		if (!isJson && ch === '/' && content[i + 1] === '/') {
			i += 2
			while (i < content.length && content[i] !== '\n') i++
			continue
		}
		if (!isJson && ch === '/' && content[i + 1] === '*') {
			i += 2
			while (i < content.length && !(content[i] === '*' && content[i + 1] === '/')) i++
			i += 2
			continue
		}
		break
	}
	return i
}

export function readQuotedString(content: string, startIdx: number): { value: string; endIdx: number } {
	const quote = content[startIdx]
	let i = startIdx + 1
	let val = ''
	while (i < content.length) {
		const ch = content[i]
		if (ch === '\\') {
			if (i + 1 < content.length) {
				val += content[i + 1]
				i += 2
				continue
			}
		}
		if (ch === quote) {
			return { value: val, endIdx: i + 1 }
		}
		val += ch
		i++
	}
	return { value: val, endIdx: content.length }
}

function skipBalancedBlock(content: string, startIdx: number, openChar: string, closeChar: string): number {
	let depth = 0
	let i = startIdx
	while (i < content.length) {
		const ch = content[i]
		if (ch === '"' || ch === "'" || ch === '`') {
			i = readQuotedString(content, i).endIdx
			continue
		}
		if (ch === openChar) depth++
		else if (ch === closeChar) {
			depth--
			if (depth === 0) return i + 1
		}
		i++
	}
	return content.length
}

const MAX_LOCALE_OBJECT_DEPTH = 64

function buildLineStarts(content: string): number[] {
	const starts = [0]
	for (let i = 0; i < content.length; i++) {
		if (content.charCodeAt(i) === 10) {
			starts.push(i + 1)
		}
	}
	return starts
}

function lineNumberFromStarts(lineStarts: number[], offset: number): number {
	let lo = 0
	let hi = lineStarts.length - 1
	while (lo <= hi) {
		const mid = (lo + hi) >>> 1
		if (lineStarts[mid] <= offset) {
			lo = mid + 1
		} else {
			hi = mid - 1
		}
	}
	return Math.max(1, hi + 1)
}

function parseObjectEntries(
	content: string,
	openBraceIdx: number,
	locale: string,
	prefix: string[],
	isJson: boolean,
	out: ILocaleKeyFact[],
	lineStarts: number[],
	depth: number = 0,
	deadlineMs?: number
): number {
	if (depth >= MAX_LOCALE_OBJECT_DEPTH) {
		return skipBalancedBlock(content, openBraceIdx, '{', '}')
	}

	let i = openBraceIdx + 1
	let iterations = 0
	while (i < content.length) {
		if (deadlineMs !== undefined && (++iterations & 255) === 0 && Date.now() >= deadlineMs) {
			return content.length
		}
		i = skipWsAndComments(content, i, isJson)
		if (i >= content.length) break

		if (content[i] === '}') {
			return i + 1
		}
		if (content[i] === ',') {
			i++
			continue
		}

		// Skip spread syntax (...other)
		if (!isJson && content.slice(i, i + 3) === '...') {
			while (i < content.length && content[i] !== ',' && content[i] !== '}' && content[i] !== '\n') i++
			continue
		}

		let keyName: string
		const keyStart = i
		if (content[i] === '"' || content[i] === "'" || (!isJson && content[i] === '`')) {
			const parsed = readQuotedString(content, i)
			keyName = parsed.value
			i = parsed.endIdx
		} else if (!isJson && /[a-zA-Z0-9_$-]/.test(content[i])) {
			while (i < content.length && /[a-zA-Z0-9_$-]/.test(content[i])) i++
			keyName = content.slice(keyStart, i)
		} else {
			i++
			continue
		}

		const keyLineStart = lineNumberFromStarts(lineStarts, keyStart)
		i = skipWsAndComments(content, i, isJson)
		if (content[i] !== ':') {
			while (i < content.length && content[i] !== ',' && content[i] !== '}') i++
			continue
		}
		i++ // skip ':'
		i = skipWsAndComments(content, i, isJson)
		if (i >= content.length) break

		const fullKey = prefix.length > 0 ? `${prefix.join('.')}.${keyName}` : keyName
		const valCh = content[i]

		if (valCh === '{') {
			i = parseObjectEntries(content, i, locale, [...prefix, keyName], isJson, out, lineStarts, depth + 1, deadlineMs)
		} else if (valCh === '"' || valCh === "'" || (!isJson && valCh === '`')) {
			const strRes = readQuotedString(content, i)
			const lineEnd = lineNumberFromStarts(lineStarts, Math.max(keyStart, strRes.endIdx - 1))
			if (keyName) {
				out.push({ key: fullKey, locale, lineStart: keyLineStart, lineEnd })
			}
			i = strRes.endIdx
		} else if (valCh === '[') {
			const endIdx = skipBalancedBlock(content, i, '[', ']')
			const lineEnd = lineNumberFromStarts(lineStarts, Math.max(keyStart, endIdx - 1))
			if (keyName) {
				out.push({ key: fullKey, locale, lineStart: keyLineStart, lineEnd })
			}
			i = endIdx
		} else {
			while (i < content.length && content[i] !== ',' && content[i] !== '}' && content[i] !== '\n') i++
			const lineEnd = lineNumberFromStarts(lineStarts, Math.max(keyStart, i - 1))
			if (keyName) {
				out.push({ key: fullKey, locale, lineStart: keyLineStart, lineEnd })
			}
		}
	}
	return i
}

/**
 * Parses a JSON or TS/JS locale dictionary file and returns flattened keys with 1-based line ranges.
 */
export function analyzeLocaleFile(
	relPath: string,
	content: string,
	deadlineMs?: number
): { localeKeys: ILocaleKeyFact[] } {
	const localeKeys: ILocaleKeyFact[] = []
	const isJson = relPath.toLowerCase().endsWith('.json')
	const fallbackLocale = inferLocaleFromPath(relPath)
	const lineStarts = buildLineStarts(content)

	if (isJson) {
		const firstBrace = content.indexOf('{')
		if (firstBrace !== -1) {
			parseObjectEntries(content, firstBrace, fallbackLocale, [], true, localeKeys, lineStarts, 0, deadlineMs)
		}
		return { localeKeys }
	}

	// TS / JS locale files: support named locale exports (e.g. `export const en = { ... }`)
	// as well as `export default { ... }` or `defineI18nLocale(() => ({ ... }))`.
	const namedExportRe = /(?:export\s+)?const\s+([a-z]{2}(?:-[a-z]{2}|_[a-z]{2})?)\s*(?::[^=]+)?=\s*\{/gi
	let m: RegExpExecArray | null
	let matchedNamed = false

	while ((m = namedExportRe.exec(content)) !== null) {
		if (deadlineMs !== undefined && Date.now() >= deadlineMs) break
		const braceIdx = content.indexOf('{', m.index + m[0].length - 1)
		if (braceIdx === -1) continue
		matchedNamed = true
		const loc = m[1]
		const endIdx = parseObjectEntries(content, braceIdx, loc, [], false, localeKeys, lineStarts, 0, deadlineMs)
		namedExportRe.lastIndex = endIdx
	}

	if (!matchedNamed && (deadlineMs === undefined || Date.now() < deadlineMs)) {
		const defaultRe = /(?:export\s+default(?:\s+defineI18nLocale\s*\([^)]*=>\s*\(?)?|module\.exports\s*=)\s*\{/m
		const dm = defaultRe.exec(content)
		const braceIdx = dm ? content.indexOf('{', dm.index + dm[0].length - 1) : content.indexOf('{')
		if (braceIdx !== -1) {
			parseObjectEntries(content, braceIdx, fallbackLocale, [], false, localeKeys, lineStarts, 0, deadlineMs)
		}
	}

	return { localeKeys }
}

export function maskCommentsAndTrackStrings(text: string): { masked: string; inString: Uint8Array } {
	const chars = text.split('')
	const inString = new Uint8Array(chars.length)
	let i = 0
	let inSingle = false
	let inDouble = false
	let inBacktick = false

	while (i < chars.length) {
		const ch = chars[i]
		const next = chars[i + 1]

		if (inSingle) {
			inString[i] = 1
			if (ch === '\\') {
				if (i + 1 < chars.length) inString[i + 1] = 1
				i += 2
				continue
			}
			if (ch === "'") inSingle = false
			i++
			continue
		}
		if (inDouble) {
			inString[i] = 1
			if (ch === '\\') {
				if (i + 1 < chars.length) inString[i + 1] = 1
				i += 2
				continue
			}
			if (ch === '"') inDouble = false
			i++
			continue
		}
		if (inBacktick) {
			inString[i] = 1
			if (ch === '\\') {
				if (i + 1 < chars.length) inString[i + 1] = 1
				i += 2
				continue
			}
			if (ch === '`') inBacktick = false
			i++
			continue
		}

		if (ch === '/' && next === '/') {
			while (i < chars.length && chars[i] !== '\n') {
				chars[i] = ' '
				i++
			}
			continue
		}
		if (ch === '/' && next === '*') {
			chars[i] = ' '
			chars[i + 1] = ' '
			i += 2
			while (i < chars.length && !(chars[i] === '*' && chars[i + 1] === '/')) {
				if (chars[i] !== '\n') chars[i] = ' '
				i++
			}
			if (i + 1 < chars.length) {
				chars[i] = ' '
				chars[i + 1] = ' '
				i += 2
			}
			continue
		}
		if (text.startsWith('<!--', i)) {
			while (i < chars.length && !text.startsWith('-->', i)) {
				if (chars[i] !== '\n') chars[i] = ' '
				i++
			}
			for (let k = 0; k < 3 && i < chars.length; k++, i++) {
				chars[i] = ' '
			}
			continue
		}

		if (ch === "'") inSingle = true
		else if (ch === '"') inDouble = true
		else if (ch === '`') inBacktick = true
		i++
	}

	return { masked: chars.join(''), inString }
}

export function extractFirstCallArgument(text: string, openParenIdx: number): { raw: string; endParenIdx: number } | null {
	let i = openParenIdx + 1
	let parenDepth = 1
	let bracketDepth = 0
	let braceDepth = 0
	let firstCommaIdx = -1

	while (i < text.length && parenDepth > 0) {
		const ch = text[i]
		if (ch === '"' || ch === "'" || ch === '`') {
			i = readQuotedString(text, i).endIdx
			continue
		}
		if (ch === '(') parenDepth++
		else if (ch === ')') {
			parenDepth--
			if (parenDepth === 0) break
		} else if (ch === '[') bracketDepth++
		else if (ch === ']' && bracketDepth > 0) bracketDepth--
		else if (ch === '{') braceDepth++
		else if (ch === '}' && braceDepth > 0) braceDepth--
		else if (ch === ',' && parenDepth === 1 && bracketDepth === 0 && braceDepth === 0 && firstCommaIdx === -1) {
			firstCommaIdx = i
		}
		i++
	}

	if (parenDepth !== 0) return null
	const argEnd = firstCommaIdx !== -1 ? firstCommaIdx : i
	return {
		raw: text.slice(openParenIdx + 1, argEnd).trim(),
		endParenIdx: i
	}
}

function scanCallsInSegment(segment: string, lineOffset: number, isScript: boolean, out: II18nCallFact[]): void {
	const { masked, inString } = maskCommentsAndTrackStrings(segment)
	const callRe = /(?<![a-zA-Z0-9_])(\$?t)\s*\(/g
	let m: RegExpExecArray | null

	while ((m = callRe.exec(masked)) !== null) {
		if (isScript && inString[m.index] === 1) continue
		const before = masked.slice(Math.max(0, m.index - 20), m.index)
		if (/\b(?:function|const|let|var)\s+$/.test(before)) continue

		const openParenIdx = m.index + m[0].length - 1
		const argRes = extractFirstCallArgument(masked, openParenIdx)
		if (!argRes || !argRes.raw) continue

		const line = lineOffset + lineNumberAt(masked, m.index) - 1
		const raw = argRes.raw

		const singleQuoted = /^'([^'\\]|\\.)*'$/.test(raw)
		const doubleQuoted = /^"([^"\\]|\\.)*"$/.test(raw)
		const staticBacktick = /^`([^`\\$]|\\.)*`$/.test(raw)

		if (singleQuoted || doubleQuoted || staticBacktick) {
			const key = readQuotedString(raw, 0).value
			if (key) {
				out.push({ key, line, isDynamic: false })
			}
		} else {
			out.push({ key: raw, line, isDynamic: true })
		}
	}
}

/**
 * Extracts static and dynamic t('...') / $t('...') calls from .vue and .ts/.js files.
 */
export function extractI18nCalls(relPath: string, content: string): II18nCallFact[] {
	if (!content.includes('t(') && !content.includes('t (')) {
		return []
	}

	const calls: II18nCallFact[] = []

	if (relPath.endsWith('.vue')) {
		const sections = extractSfcSections(content)
		if (sections.template) {
			const startLine = lineNumberAt(content, sections.template.bodyStartOffset)
			scanCallsInSegment(sections.template.body, startLine, false, calls)
		}
		for (const sc of sections.scripts) {
			const startLine = lineNumberAt(content, sc.bodyStartOffset)
			scanCallsInSegment(sc.body, startLine, true, calls)
		}
	} else {
		scanCallsInSegment(content, 1, true, calls)
	}

	// Deduplicate identical (line, key, isDynamic) entries
	const seen = new Set<string>()
	return calls.filter(c => {
		const k = `${c.line}:${c.isDynamic ? 'd' : 's'}:${c.key}`
		if (seen.has(k)) return false
		seen.add(k)
		return true
	})
}

function appendLocaleKeys(
	localesSet: Set<string>,
	keys: Map<string, IWorkspaceI18nLocation[]>,
	filePath: string,
	localeKeys: ILocaleKeyFact[]
): void {
	for (const lk of localeKeys) {
		localesSet.add(lk.locale)
		let list = keys.get(lk.key)
		if (!list) {
			list = []
			keys.set(lk.key, list)
		}
		list.push({
			filePath,
			locale: lk.locale,
			lineStart: lk.lineStart,
			lineEnd: lk.lineEnd
		})
	}
}

/**
 * Aggregates indexed locale dictionaries into a workspace-wide lookup summary.
 */
export function buildWorkspaceI18nSummary(files: Map<string, IFileRecord>): IWorkspaceI18nSummary {
	const localesSet = new Set<string>()
	const keys = new Map<string, IWorkspaceI18nLocation[]>()

	const sortedPaths = Array.from(files.keys()).sort()
	for (const filePath of sortedPaths) {
		const rec = files.get(filePath)!
		if (!rec.facts.localeKeys || rec.facts.localeKeys.length === 0) continue
		appendLocaleKeys(localesSet, keys, filePath, rec.facts.localeKeys)
	}

	return {
		locales: Array.from(localesSet).sort(),
		keys
	}
}

/**
 * Synchronously collects workspace locale dictionaries for tools like `katlux_validate_code`.
 */
export function collectWorkspaceLocaleKeysSync(root: string): IWorkspaceI18nSummary {
	const localesSet = new Set<string>()
	const keys = new Map<string, IWorkspaceI18nLocation[]>()
	const localeFiles: string[] = []
	const startTime = Date.now()
	let fileCount = 0

	const walkDir = (dir: string, relPrefix: string, depth: number) => {
		if (depth > 8) return
		if (fileCount >= DEFAULT_WALK_MAX_FILES || Date.now() - startTime >= DEFAULT_WALK_TIMEOUT_MS) return
		let entries
		try {
			entries = readdirSync(dir, { withFileTypes: true })
		} catch {
			return
		}
		for (const entry of entries) {
			if (fileCount >= DEFAULT_WALK_MAX_FILES || Date.now() - startTime >= DEFAULT_WALK_TIMEOUT_MS) break
			if (entry.isDirectory()) {
				if (EXCLUDED_DIRS.has(entry.name) || entry.name.startsWith('.')) continue
				if (entry.name === 'tests' || entry.name === '__tests__' || entry.name === 'e2e') continue
				walkDir(join(dir, entry.name), relPrefix ? `${relPrefix}/${entry.name}` : entry.name, depth + 1)
			} else if (entry.isFile()) {
				fileCount++
				const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name
				if (isLocaleFilePath(relPath)) {
					localeFiles.push(relPath)
				}
			}
		}
	}

	walkDir(root, '', 0)
	localeFiles.sort()

	for (const relPath of localeFiles) {
		try {
			const content = safeReadFile(root, relPath)
			if (content === null) continue
			const { localeKeys } = analyzeLocaleFile(relPath, content)
			appendLocaleKeys(localesSet, keys, relPath, localeKeys)
		} catch {
			// ignore unreadable locale file
		}
	}

	return {
		locales: Array.from(localesSet).sort(),
		keys
	}
}
