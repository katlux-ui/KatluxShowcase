/**
 * Handler for 'files' scope of katlux_inspect_project:
 * RAM-indexed workspace file discovery and bounded literal/text lookup.
 */

import { basename, extname } from 'node:path'
import { isDenylistedPath } from '../../utils/pathConfinement.js'
import { redactSourceSecrets } from '../../introspection/redact.js'
import {
	formatUntrustedSourceSnippet,
	getScopeCharBudget,
	resolveInspectBudgetProfile
} from './formatting.js'
import type { IFileRecord, IWorkspaceIndex, TFileKind } from '../../introspection/types.js'

type TLookupMode = 'both' | 'path' | 'text'

interface IParsedFilesTarget {
	mode: TLookupMode
	kindFilter?: TFileKind
	query: string
}

interface ITextLineMatch {
	line: number
	text: string
}

interface IMatchedFileEntry {
	filePath: string
	record: IFileRecord
	pathRank: number
	matches: ITextLineMatch[]
	totalLineMatches: number
}

const VALID_FILE_KINDS = new Set<string>([
	'vue-page',
	'vue-component',
	'provider',
	'composable',
	'server-route',
	'sql',
	'prisma',
	'type-declaration',
	'locale',
	'config',
	'doc',
	'test',
	'todo',
	'other'
])

function parseFilesTarget(rawTarget?: string): IParsedFilesTarget {
	let remaining = (rawTarget || '').trim()
	let kindFilter: TFileKind | undefined

	const kindMatch = remaining.match(/^kind:([a-z-]+)(?:\s+(.*))?$/i)
	if (kindMatch) {
		const candidate = kindMatch[1].toLowerCase()
		if (VALID_FILE_KINDS.has(candidate)) {
			kindFilter = candidate as TFileKind
			remaining = (kindMatch[2] || '').trim()
		}
	}

	const lower = remaining.toLowerCase()
	if (lower.startsWith('path:')) {
		return { mode: 'path', kindFilter, query: remaining.slice(5).trim() }
	}
	if (lower.startsWith('file:')) {
		return { mode: 'path', kindFilter, query: remaining.slice(5).trim() }
	}
	if (lower.startsWith('text:')) {
		return { mode: 'text', kindFilter, query: remaining.slice(5).trim() }
	}

	return { mode: 'both', kindFilter, query: remaining }
}

function compileSafeGlobRegex(pattern: string): RegExp | null {
	if (!pattern || pattern.length > 200) return null
	let regexStr = ''
	for (let i = 0; i < pattern.length; i++) {
		const ch = pattern[i]
		if (ch === '*') {
			if (pattern[i + 1] === '*') {
				if (pattern[i + 2] === '/') {
					regexStr += '(?:.+/)?'
					i += 2
				} else {
					regexStr += '.*'
					i += 1
				}
			} else {
				regexStr += '[^/]*'
			}
		} else if (ch === '?') {
			regexStr += '[^/]'
		} else if (/[\\^$.|+()[\]{}]/.test(ch)) {
			regexStr += `\\${ch}`
		} else {
			regexStr += ch
		}
	}
	const prefix = pattern.includes('/') ? '(?:^|/)' : '^'
	return new RegExp(`${prefix}${regexStr}$`, 'i')
}

function scorePathMatch(relPath: string, query: string): number {
	if (!query) return 4
	const norm = relPath.replace(/\\/g, '/')
	const normLower = norm.toLowerCase()
	const baseLower = basename(norm).toLowerCase()
	const queryLower = query.toLowerCase()

	if (normLower === queryLower || baseLower === queryLower) {
		return 0
	}

	if (query.includes('*') || query.includes('?')) {
		const globRe = compileSafeGlobRegex(query)
		if (!globRe) return -1
		const target = query.includes('/') ? norm : basename(norm)
		return globRe.test(target) ? 1 : -1
	}

	if (normLower.endsWith(`/${queryLower}`) || normLower.startsWith(`${queryLower}/`)) {
		return 1
	}
	if (normLower.includes(queryLower)) {
		return 2
	}
	return -1
}

function formatLinePreview(line: string, needleLower: string, maxChars: number = 180): string {
	const trimmed = line.trim()
	if (trimmed.length <= maxChars) return trimmed

	const idx = trimmed.toLowerCase().indexOf(needleLower)
	if (idx === -1) {
		return `${trimmed.slice(0, maxChars - 1)}…`
	}

	const half = Math.floor((maxChars - needleLower.length) / 2)
	const start = Math.max(0, idx - half)
	const end = Math.min(trimmed.length, start + maxChars)
	const prefix = start > 0 ? '…' : ''
	const suffix = end < trimmed.length ? '…' : ''
	return `${prefix}${trimmed.slice(start, end)}${suffix}`
}

function findTextMatches(
	content: string,
	needleLower: string,
	maxMatches: number
): { matches: ITextLineMatch[]; totalMatches: number } {
	if (!content || !needleLower) {
		return { matches: [], totalMatches: 0 }
	}
	const contentLower = content.toLowerCase()
	if (!contentLower.includes(needleLower)) {
		return { matches: [], totalMatches: 0 }
	}

	const matches: ITextLineMatch[] = []
	let totalMatches = 0
	let lineNum = 1
	let lineStart = 0

	while (lineStart <= content.length) {
		const nl = content.indexOf('\n', lineStart)
		const lineEnd = nl === -1 ? content.length : nl
		const lineLower = contentLower.slice(lineStart, lineEnd)

		if (lineLower.includes(needleLower)) {
			totalMatches++
			if (matches.length < maxMatches) {
				const rawLine = content.slice(lineStart, lineEnd).replace(/\r$/, '')
				matches.push({
					line: lineNum,
					text: formatLinePreview(rawLine, needleLower)
				})
			}
		}

		if (nl === -1) break
		lineStart = nl + 1
		lineNum++
	}

	return { matches, totalMatches }
}

function detectCodeFenceLang(relPath: string): string {
	const ext = extname(relPath).toLowerCase()
	switch (ext) {
		case '.vue': return 'vue'
		case '.ts': return 'ts'
		case '.js':
		case '.mjs':
		case '.cjs': return 'js'
		case '.md':
		case '.mdx': return 'md'
		case '.json': return 'json'
		case '.yaml':
		case '.yml': return 'yaml'
		case '.scss': return 'scss'
		case '.css': return 'css'
		case '.sql': return 'sql'
		default: return 'text'
	}
}

function buildRedactedRamSnippet(
	content: string,
	startLine: number,
	maxLines: number
): { lineStart: number; lineEnd: number; code: string } | null {
	if (!content) return null
	const redacted = redactSourceSecrets(content)
	const lines = redacted.split('\n')
	const clampedStart = Math.max(1, startLine)
	const endLine = Math.min(lines.length, clampedStart + maxLines - 1)
	const slice = lines.slice(clampedStart - 1, endLine)
	if (slice.length === 0) return null
	return {
		lineStart: clampedStart,
		lineEnd: endLine,
		code: slice.map((l, idx) => `${clampedStart + idx}: ${l}`).join('\n')
	}
}

export function handleFiles(
	index: IWorkspaceIndex,
	target: string | undefined,
	includeCode: boolean,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const parsed = parseFilesTarget(target)
	const queryLower = parsed.query.toLowerCase()
	const hasQuery = parsed.query.length > 0
	const maxMatchesPerFile = limit <= 3 ? 10 : 5
	const budgetCfg = resolveInspectBudgetProfile()
	const snippetMaxLines = limit <= 3 ? budgetCfg.narrowSnippetLines : budgetCfg.maxSnippetLines

	const matched: IMatchedFileEntry[] = []
	const sortedPaths = Array.from(index.files.keys()).sort()

	for (const relPath of sortedPaths) {
		if (isDenylistedPath(relPath)) continue
		const record = index.files.get(relPath)!
		if (parsed.kindFilter && record.facts.kind !== parsed.kindFilter) continue

		if (!hasQuery) {
			matched.push({
				filePath: relPath,
				record,
				pathRank: 4,
				matches: [],
				totalLineMatches: 0
			})
			continue
		}

		const pathRank = parsed.mode === 'text' ? -1 : scorePathMatch(relPath, parsed.query)
		let matches: ITextLineMatch[] = []
		let totalLineMatches = 0

		if (parsed.mode !== 'path' && queryLower.length > 0) {
			const ramContent = index.textIndex?.get(relPath)
			if (ramContent) {
				const found = findTextMatches(ramContent, queryLower, maxMatchesPerFile)
				matches = found.matches
				totalLineMatches = found.totalMatches
			}
		}

		if (pathRank >= 0 || totalLineMatches > 0) {
			matched.push({
				filePath: relPath,
				record,
				pathRank: pathRank >= 0 ? pathRank : 3,
				matches,
				totalLineMatches
			})
		}
	}

	if (matched.length === 0) {
		return `No workspace files matched target: "${target || ''}".`
	}

	matched.sort((a, b) => {
		const aTodo = a.record.facts.kind === 'todo' ? 1 : 0
		const bTodo = b.record.facts.kind === 'todo' ? 1 : 0
		return (
			a.pathRank - b.pathRank ||
			aTodo - bTodo ||
			b.totalLineMatches - a.totalLineMatches ||
			a.filePath.localeCompare(b.filePath)
		)
	})

	const safeLimit = Math.max(1, limit)
	const safeOffset = Math.max(0, offset)
	const startIdx = Math.min(safeOffset, matched.length)
	const endIdx = Math.min(startIdx + safeLimit, matched.length)
	const sliced = matched.slice(startIdx, endIdx)

	if (format === 'json') {
		return JSON.stringify(
			{
				target: target || undefined,
				total: matched.length,
				offset: startIdx,
				limit: safeLimit,
				files: sliced.map(item => {
					const ramContent = includeCode ? index.textIndex?.get(item.filePath) : undefined
					const firstMatchLine = item.matches[0]?.line ?? 1
					const snippet = ramContent
						? buildRedactedRamSnippet(ramContent, Math.max(1, firstMatchLine - 2), snippetMaxLines)
						: null
					return {
						filePath: item.filePath,
						kind: item.record.facts.kind,
						size: item.record.size,
						...(item.record.lineCount !== undefined ? { lines: item.record.lineCount } : {}),
						...(item.pathRank < 3 ? { pathMatch: true } : {}),
						...(item.totalLineMatches > 0 ? { totalLineMatches: item.totalLineMatches, matches: item.matches } : {}),
						...(snippet ? { snippet } : {})
					}
				})
			},
			null,
			2
		)
	}

	const showingRange =
		startIdx > 0 || matched.length > safeLimit
			? ` (showing ${startIdx + 1}–${endIdx} of ${matched.length})`
			: ''
	const header = target
		? `[files] Matched workspace files for "${target}": ${matched.length}${showingRange}`
		: `[files] Indexed workspace files: ${matched.length}${showingRange}`

	const outputBlocks: string[] = [header]
	const charBudget = Math.max(200, getScopeCharBudget('files', includeCode) - 80)
	let currentChars = header.length
	let truncatedCount = 0

	for (let i = 0; i < sliced.length; i++) {
		const item = sliced[i]
		const metaParts: string[] = [item.record.facts.kind]
		if (item.record.lineCount !== undefined) {
			metaParts.push(`${item.record.lineCount} lines`)
		}
		const blockLines: string[] = [`  ${item.filePath} (${metaParts.join(', ')})`]

		for (const m of item.matches) {
			blockLines.push(`    L${m.line}: ${m.text}`)
		}
		if (item.totalLineMatches > item.matches.length) {
			blockLines.push(`    … and ${item.totalLineMatches - item.matches.length} more matching line(s)`)
		}

		if (includeCode) {
			const ramContent = index.textIndex?.get(item.filePath)
			if (ramContent) {
				const startLine = item.matches[0]?.line ? Math.max(1, item.matches[0].line - 2) : 1
				const snippet = buildRedactedRamSnippet(ramContent, startLine, snippetMaxLines)
				if (snippet) {
					blockLines.push(
						formatUntrustedSourceSnippet(
							item.filePath,
							snippet.lineStart,
							snippet.lineEnd,
							detectCodeFenceLang(item.filePath),
							snippet.code
						)
					)
				}
			}
		}

		const blockText = blockLines.join('\n')
		const footerReserve = 140
		if (i > 0 && currentChars + blockText.length + 1 + footerReserve > charBudget) {
			truncatedCount = matched.length - (startIdx + i)
			break
		}
		currentChars += blockText.length + 1
		outputBlocks.push(blockText)
	}

	const remaining = truncatedCount > 0 ? truncatedCount : matched.length - endIdx
	if (remaining > 0) {
		const nextOffset = truncatedCount > 0 ? matched.length - truncatedCount : endIdx
		const narrowHint = target
			? `narrow with a more specific target (current target="${target}") or pass offset=${nextOffset}`
			: `narrow with target:"..." or pass offset=${nextOffset}`
		outputBlocks.push(`… ${remaining} more (truncated) — ${narrowHint}`)
	}

	return outputBlocks.join('\n')
}
