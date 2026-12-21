import { existsSync, readdirSync, statSync, readFileSync, openSync, readSync, closeSync } from 'node:fs'
import { join, basename } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import {
	cleanString,
	estimateTokens,
	formatDateTime,
	getBrainDirs,
	getWeekKey,
	normalizePromptTitle,
	TOPIC_COLUMN_WIDTH,
	truncateTopic
} from './formatAndDates.mjs'

const HEADER_PREVIEW_BYTES = 16_384
const EXACT_PARSE_MAX_BYTES = 524_288
const SAMPLE_WINDOW_BYTES = 65_536
const GIANT_LINE_CONTENT_RATIO = 0.86

/** Resolves separated output/reasoning/full text parts for a parsed step. */
export function resolveStepContentParts(step) {
	if (!step) return { fullText: '', responseText: '', thinkingText: '' }
	const type = step.type || 'OTHER'
	if (type === 'REASONING') {
		const thinkingText = typeof step.thinking === 'string' && step.thinking
			? step.thinking
			: (typeof step.reasoning === 'string' && step.reasoning
				? step.reasoning
				: (typeof step.content === 'string' ? step.content : ''))
		return { fullText: thinkingText, responseText: '', thinkingText }
	}
	if (type === 'PLANNER_RESPONSE') {
		const responseParts = []
		if (typeof step.content === 'string' && step.content) responseParts.push(step.content)
		else if (step.content && typeof step.content !== 'string') responseParts.push(JSON.stringify(step.content))
		const thinkingText = typeof step.thinking === 'string' && step.thinking
			? step.thinking
			: (typeof step.reasoning === 'string' && step.reasoning ? step.reasoning : '')
		const toolText = step.tool_calls ? JSON.stringify(step.tool_calls) : ''
		if (toolText) responseParts.push(toolText)

		const fullParts = []
		if (typeof step.content === 'string' && step.content) fullParts.push(step.content)
		else if (step.content && typeof step.content !== 'string') fullParts.push(JSON.stringify(step.content))
		if (thinkingText) fullParts.push(thinkingText)
		if (toolText) fullParts.push(toolText)

		return {
			fullText: fullParts.join('\n'),
			responseText: responseParts.join('\n'),
			thinkingText
		}
	}
	let text = ''
	if (typeof step.content === 'string') text = step.content
	else if (step.tool_calls) text = JSON.stringify(step.tool_calls)
	else if (step.content) text = JSON.stringify(step.content)
	return { fullText: text, responseText: text, thinkingText: '' }
}

/** Resolves normalized text payload for a parsed step to estimate BPE tokens consistently. */
export function resolveStepContent(step) {
	return resolveStepContentParts(step).fullText
}

/** Returns true when a file path points to internal brain or `.system_generated` spill artifacts. */
export function isInternalArtifactPath(filePath) {
	if (!filePath) return false
	const normalized = cleanString(filePath).replace(/^file:\/\//, '').replace(/\\/g, '/')
	return (
		normalized.includes('/.system_generated/') ||
		normalized.startsWith('.system_generated/') ||
		normalized.endsWith('/.system_generated') ||
		normalized.includes('/.gemini/antigravity/brain/') ||
		normalized.includes('/.gemini/antigravity-ide/brain/')
	)
}

function parseTimestampValue(rawVal) {
	if (rawVal === undefined || rawVal === null || rawVal === '') return null
	let d
	if (typeof rawVal === 'number' || /^\d{10,13}$/.test(String(rawVal))) {
		const num = Number(rawVal)
		d = new Date(num < 1e11 ? num * 1000 : num)
	} else {
		d = new Date(String(rawVal))
	}
	return !Number.isNaN(d.getTime()) && d.getTime() > 0 ? d : null
}

/** Extracts the earliest step timestamp from the beginning of a JSONL transcript file. */
export function extractTranscriptStartTime(filePath) {
	if (!filePath || !existsSync(filePath)) return null
	let fd
	try {
		fd = openSync(filePath, 'r')
		const buf = Buffer.alloc(4096)
		const bytesRead = readSync(fd, buf, 0, buf.length, 0)
		if (bytesRead <= 0) return null
		const head = buf.toString('utf8', 0, bytesRead)

		const nlIdx = head.indexOf('\n')
		const firstLine = (nlIdx === -1 ? head : head.slice(0, nlIdx)).trim()
		if (firstLine) {
			try {
				const obj = JSON.parse(firstLine)
				const candidate =
					obj.created_at ??
					obj.timestamp ??
					obj.createdAt ??
					obj.payload?.created_at ??
					obj.payload?.timestamp
				const parsed = parseTimestampValue(candidate)
				if (parsed) return parsed
			} catch {
				// Fall through to regex extraction when line 1 exceeds 4KB
			}
		}

		const strMatch = head.match(/"(?:created_at|timestamp|createdAt)"\s*:\s*"([^"]+)"/)
		if (strMatch) {
			const parsed = parseTimestampValue(strMatch[1])
			if (parsed) return parsed
		}
		const numMatch = head.match(/"(?:created_at|timestamp|createdAt)"\s*:\s*(\d{10,13})\b/)
		if (numMatch) {
			const parsed = parseTimestampValue(numMatch[1])
			if (parsed) return parsed
		}
		return null
	} catch {
		return null
	} finally {
		if (fd !== undefined) {
			try { closeSync(fd) } catch { /* ignore fd close errors */ }
		}
	}
}

/**
 * Resolves conversation `createdAt`:
 * 1. First-line timestamp from transcript JSONL
 * 2. Valid `birthtime` (`birthtimeMs > 0`) on fallback stat
 * 3. `mtime` fallback, clamped so `createdAt <= lastActive` always holds
 */
export function resolveConversationCreatedAt(transcriptPath, fallbackStat, lastActive) {
	let createdAt = transcriptPath ? extractTranscriptStartTime(transcriptPath) : null
	if (!createdAt) {
		createdAt = fallbackStat.birthtimeMs > 0
			? new Date(fallbackStat.birthtimeMs)
			: new Date(fallbackStat.mtime.getTime())
	}
	if (createdAt.getTime() > lastActive.getTime()) {
		return new Date(lastActive.getTime())
	}
	return createdAt
}

/** Streams remaining bytes of an open file descriptor to match a lowercase search query across chunk boundaries. */
export function searchTranscriptFd(fd, startOffset, totalSize, normalizedQuery, initialOverlap = '') {
	if (!normalizedQuery || startOffset >= totalSize) return false
	const overlapKeep = Math.max(64, normalizedQuery.length * 2)
	let carry = initialOverlap.slice(-overlapKeep).toLowerCase()
	const buf = Buffer.alloc(SAMPLE_WINDOW_BYTES)
	const decoder = new StringDecoder('utf8')
	let offset = startOffset

	while (offset < totalSize) {
		const toRead = Math.min(buf.length, totalSize - offset)
		const bytesRead = readSync(fd, buf, 0, toRead, offset)
		if (bytesRead <= 0) break
		offset += bytesRead
		const decoded = decoder.write(buf.subarray(0, bytesRead)).toLowerCase()
		const combined = carry + decoded
		if (combined.includes(normalizedQuery)) return true
		carry = combined.slice(-overlapKeep)
	}

	const trailing = decoder.end().toLowerCase()
	return trailing ? (carry + trailing).includes(normalizedQuery) : false
}

function measureSampleWindowRatio(windowText, trimLeadingPartial, trimTrailingPartial, lineCharsFn) {
	let start = 0
	if (trimLeadingPartial) {
		const firstNl = windowText.indexOf('\n')
		if (firstNl === -1) return null
		start = firstNl + 1
	}
	let end = windowText.length
	if (trimTrailingPartial) {
		const lastNl = windowText.lastIndexOf('\n')
		if (lastNl === -1 || lastNl < start) return null
		end = lastNl
	}

	let sampleBytes = 0
	let sampleChars = 0
	let sampleLines = 0
	let cursor = start
	while (cursor <= end) {
		const nextNl = windowText.indexOf('\n', cursor)
		const lineEnd = nextNl === -1 || nextNl > end ? end : nextNl
		const line = windowText.slice(cursor, lineEnd).trim()
		if (line) {
			const chars = lineCharsFn(line)
			if (chars !== null) {
				sampleBytes += Buffer.byteLength(line, 'utf8') + 1
				sampleChars += chars
				sampleLines++
			}
		}
		if (nextNl === -1 || nextNl >= end) break
		cursor = nextNl + 1
	}

	if (sampleBytes === 0 || sampleLines === 0) return null
	return {
		ratio: sampleChars / sampleBytes,
		avgBytesPerStep: sampleBytes / sampleLines
	}
}

/**
 * Estimates transcript tokens consistently with `analyzeSession`:
 * - Exact parsed step-content sum for transcripts up to 512 KB
 * - Stratified 3-window (head / middle / tail) content-to-byte ratio calibration for > 512 KB transcripts
 */
export function estimateTranscriptTokens(fd, totalSize, fullTextOrNull, lineCharsFn = defaultAntigravityLineChars) {
	if (totalSize <= 0) return { estimatedTokens: 0, stepsCount: 0 }

	if (typeof fullTextOrNull === 'string') {
		let totalChars = 0
		let stepsCount = 0
		let cursor = 0
		while (cursor < fullTextOrNull.length) {
			const nextNl = fullTextOrNull.indexOf('\n', cursor)
			const lineEnd = nextNl === -1 ? fullTextOrNull.length : nextNl
			const line = fullTextOrNull.slice(cursor, lineEnd).trim()
			if (line) {
				const chars = lineCharsFn(line)
				if (chars !== null) {
					totalChars += chars
					stepsCount++
				}
			}
			if (nextNl === -1) break
			cursor = nextNl + 1
		}
		if (stepsCount > 0) {
			return { estimatedTokens: estimateTokens(totalChars), stepsCount }
		}
		return {
			estimatedTokens: estimateTokens(Math.round(totalSize * GIANT_LINE_CONTENT_RATIO)),
			stepsCount: Math.max(1, Math.round(totalSize / 1450))
		}
	}

	const winBuf = Buffer.alloc(SAMPLE_WINDOW_BYTES)
	const readWindow = (offset) => {
		const len = Math.min(SAMPLE_WINDOW_BYTES, totalSize - offset)
		const n = readSync(fd, winBuf, 0, len, offset)
		return winBuf.toString('utf8', 0, n)
	}

	const midOffset = Math.max(0, Math.floor((totalSize - SAMPLE_WINDOW_BYTES) / 2))
	const tailOffset = Math.max(0, totalSize - SAMPLE_WINDOW_BYTES)

	const headStats = measureSampleWindowRatio(readWindow(0), false, true, lineCharsFn)
	const midStats = measureSampleWindowRatio(readWindow(midOffset), midOffset > 0, true, lineCharsFn)
	const tailText = readWindow(tailOffset)
	const tailEndsWithNewline = tailText.endsWith('\n') || tailOffset + Buffer.byteLength(tailText, 'utf8') === totalSize
	const tailStats = measureSampleWindowRatio(tailText, tailOffset > 0, !tailEndsWithNewline, lineCharsFn)

	const ratios = [
		headStats ? headStats.ratio : GIANT_LINE_CONTENT_RATIO,
		midStats ? midStats.ratio : GIANT_LINE_CONTENT_RATIO,
		tailStats ? tailStats.ratio : GIANT_LINE_CONTENT_RATIO
	]
	const avgRatio = (ratios[0] + ratios[1] + ratios[2]) / 3
	const validStepSizes = [headStats, midStats, tailStats].filter(Boolean).map(s => s.avgBytesPerStep)
	const avgStepBytes = validStepSizes.length > 0
		? validStepSizes.reduce((a, b) => a + b, 0) / validStepSizes.length
		: 1450

	return {
		estimatedTokens: estimateTokens(Math.round(totalSize * avgRatio)),
		stepsCount: Math.max(1, Math.round(totalSize / Math.max(100, avgStepBytes)))
	}
}

function defaultAntigravityLineChars(line) {
	try {
		const obj = JSON.parse(line)
		return resolveStepContent(obj).length
	} catch {
		return null
	}
}

function detectProjectFromChunk(chunk) {
	const m1 = chunk.match(/\[URI\] -> \[CorpusName\]:\s*\n([^\s\n\r]+)\s*->/)
	if (m1) return basename(m1[1])
	const m2 = chunk.match(/\/Desktop\/projects\/([a-zA-Z0-9_-]+)/)
	if (m2) return m2[1]
	const m3 = chunk.match(/\/projects\/([a-zA-Z0-9_-]+)/)
	if (m3) return m3[1]
	return 'Unknown'
}

function extractSubagentPromptFromSystemMessage(content) {
	if (!content || typeof content !== 'string') return ''
	const m = content.match(/\[Message\]\s+timestamp=\S+\s+sender=(?!system\b)\S+\s+priority=\S+\s+content=([\s\S]*?)(?:<\/SYSTEM_MESSAGE>|$)/)
	return m && m[1].trim() ? `[subagent] ${m[1].trim()}` : ''
}

function extractFirstUserPromptFromChunk(chunk) {
	let cursor = 0
	let subagentFallback = ''
	while (cursor < chunk.length) {
		const nextNl = chunk.indexOf('\n', cursor)
		if (nextNl === -1 && chunk.length >= HEADER_PREVIEW_BYTES) break
		const lineEnd = nextNl === -1 ? chunk.length : nextNl
		const line = chunk.slice(cursor, lineEnd).trim()
		if (line) {
			try {
				const obj = JSON.parse(line)
				if (obj.type === 'USER_INPUT' && typeof obj.content === 'string' && obj.content.trim()) {
					return obj.content
				}
				if (!subagentFallback && obj.type === 'SYSTEM_MESSAGE' && typeof obj.content === 'string') {
					subagentFallback = extractSubagentPromptFromSystemMessage(obj.content)
				}
			} catch {
				break
			}
		}
		if (nextNl === -1) break
		cursor = nextNl + 1
	}

	const contentMatch = chunk.match(/"type"\s*:\s*"USER_INPUT"[\s\S]*?"content"\s*:\s*"((?:\\.|[^"\\])*)/)
	if (contentMatch) return contentMatch[1]

	if (subagentFallback) return subagentFallback

	const sysMatch = chunk.match(/"type"\s*:\s*"SYSTEM_MESSAGE"[\s\S]*?\[Message\]\s+timestamp=\S+\s+sender=(?!system\b)\S+\s+priority=\S+\s+content=((?:\\.|[^"\\])*)/)
	if (sysMatch && sysMatch[1].trim()) return `[subagent] ${sysMatch[1].trim()}`
	return ''
}

/**
 * Performs fast 16KB header inspection for metadata (and full-file search when `searchQuery` is non-empty).
 */
export function getConversationPreviewFast(dirPath, searchQuery = '') {
	const pFull = join(dirPath, '.system_generated/logs/transcript_full.jsonl')
	const pNorm = join(dirPath, '.system_generated/logs/transcript.jsonl')
	const p = existsSync(pFull) ? pFull : pNorm
	if (!existsSync(p)) {
		return { project: 'Unknown', title: '(empty transcript)', fullTitle: '', rawSize: 0, estimatedTokens: 0, matchesSearch: false, stepsCount: 0 }
	}

	let fd
	try {
		const stat = statSync(p)
		if (stat.size === 0) {
			return { project: 'Unknown', title: '(empty transcript)', fullTitle: '', rawSize: 0, estimatedTokens: 0, matchesSearch: false, stepsCount: 0 }
		}

		const q = searchQuery ? String(searchQuery).toLowerCase() : ''
		fd = openSync(p, 'r')

		let headerChunk = ''
		let fullText = null
		let headerBytesRead = 0

		if (stat.size <= EXACT_PARSE_MAX_BYTES) {
			const buf = Buffer.alloc(stat.size)
			const bytesRead = readSync(fd, buf, 0, stat.size, 0)
			fullText = buf.toString('utf8', 0, bytesRead)
			headerChunk = fullText.length > HEADER_PREVIEW_BYTES ? fullText.slice(0, HEADER_PREVIEW_BYTES) : fullText
			headerBytesRead = bytesRead
		} else {
			const buf = Buffer.alloc(HEADER_PREVIEW_BYTES)
			headerBytesRead = readSync(fd, buf, 0, HEADER_PREVIEW_BYTES, 0)
			headerChunk = buf.toString('utf8', 0, headerBytesRead)
		}

		let project = detectProjectFromChunk(headerChunk)
		if (project === 'Unknown' && fullText && fullText.length > headerChunk.length) {
			project = detectProjectFromChunk(fullText)
		}

		const rawPrompt = extractFirstUserPromptFromChunk(fullText || headerChunk)
		const fullTitle = normalizePromptTitle(rawPrompt)
		const title = fullTitle
			? truncateTopic(fullTitle, TOPIC_COLUMN_WIDTH)
			: '(no user prompt recorded)'

		let matchesSearch = false
		if (q) {
			if (fullText !== null) {
				matchesSearch = fullText.toLowerCase().includes(q)
			} else if (headerChunk.toLowerCase().includes(q)) {
				matchesSearch = true
			} else {
				matchesSearch = searchTranscriptFd(fd, headerBytesRead, stat.size, q, headerChunk)
			}
		}

		const { estimatedTokens, stepsCount } = estimateTranscriptTokens(fd, stat.size, fullText, defaultAntigravityLineChars)

		return {
			project,
			title,
			fullTitle,
			rawSize: stat.size,
			estimatedTokens,
			matchesSearch,
			stepsCount
		}
	} catch {
		return { project: 'Unknown', title: '(read error)', fullTitle: '', rawSize: 0, estimatedTokens: 0, matchesSearch: false, stepsCount: 0 }
	} finally {
		if (fd !== undefined) {
			try { closeSync(fd) } catch { /* ignore fd close errors */ }
		}
	}
}

/**
 * Lists all Antigravity conversation directories sorted newest-first by activity time.
 */
export function getConversations(brainDirs = getBrainDirs()) {
	const validDirs = brainDirs.filter(d => existsSync(d))
	if (validDirs.length === 0) return []

	const seen = new Set()
	const results = []

	for (const bDir of validDirs) {
		const entries = readdirSync(bDir, { withFileTypes: true })
		for (const e of entries) {
			if (!e.isDirectory() || e.name === 'tempmediaStorage' || e.name.startsWith('.')) continue
			if (seen.has(e.name)) continue
			seen.add(e.name)

			const dirPath = join(bDir, e.name)
			const transcriptFullPath = join(dirPath, '.system_generated/logs/transcript_full.jsonl')
			const transcriptPath = join(dirPath, '.system_generated/logs/transcript.jsonl')
			const hasFull = existsSync(transcriptFullPath)
			const hasNorm = existsSync(transcriptPath)
			const primaryTranscript = hasFull ? transcriptFullPath : (hasNorm ? transcriptPath : null)

			const dirStat = statSync(dirPath)
			let lastActive = dirStat.mtime
			if (hasFull || hasNorm) {
				try {
					const fullMtime = hasFull ? statSync(transcriptFullPath).mtime : null
					const normMtime = hasNorm ? statSync(transcriptPath).mtime : null
					if (fullMtime && normMtime) {
						lastActive = fullMtime.getTime() >= normMtime.getTime() ? fullMtime : normMtime
					} else {
						lastActive = fullMtime || normMtime || dirStat.mtime
					}
				} catch { /* fall back to directory mtime */ }
			}

			let createdAt = extractTranscriptStartTime(hasFull ? transcriptFullPath : null) ||
				extractTranscriptStartTime(hasNorm ? transcriptPath : null)
			if (!createdAt) {
				createdAt = resolveConversationCreatedAt(primaryTranscript, dirStat, lastActive)
			} else if (createdAt.getTime() > lastActive.getTime()) {
				createdAt = new Date(lastActive.getTime())
			}

			results.push({
				id: e.name,
				path: dirPath,
				createdAt,
				lastActive,
				mtime: lastActive,
				weekKey: getWeekKey(lastActive)
			})
		}
	}

	return results.sort((a, b) => b.lastActive.getTime() - a.lastActive.getTime())
}

/**
 * Parses a conversation's JSONL transcript into structured step entries.
 */
export function parseTranscript(conversationDir) {
	const transcriptFullPath = join(conversationDir, '.system_generated/logs/transcript_full.jsonl')
	const transcriptPath = join(conversationDir, '.system_generated/logs/transcript.jsonl')
	const targetPath = existsSync(transcriptFullPath) ? transcriptFullPath : transcriptPath
	if (!existsSync(targetPath)) return null

	const raw = readFileSync(targetPath, 'utf-8')
	const lines = raw.trim().split('\n').filter(Boolean)

	const steps = []
	for (let i = 0; i < lines.length; i++) {
		try {
			const obj = JSON.parse(lines[i])
			steps.push(obj)
		} catch { /* skip malformed JSONL line */ }
	}
	return steps
}

function mapGenericToolCategory(toolName) {
	const name = String(toolName || '')
	if (name === 'read_file' || name === 'view_file' || name === 'Read') return 'VIEW_FILE'
	if (name === 'run_command' || name === 'manage_task' || name === 'Bash') return 'RUN_COMMAND'
	if ([
		'edit_file', 'write_file', 'replace_file_content', 'multi_replace_file_content', 'write_to_file',
		'Edit', 'Write', 'MultiEdit', 'apply_patch', 'str_replace_editor', 'create_file'
	].includes(name)) {
		return 'CODE_ACTION'
	}
	if (name === 'call_mcp_tool' || name.startsWith('mcp_') || name.startsWith('katlux_')) return 'MCP_TOOL'
	if (name === 'grep_search' || name === 'Grep') return 'GREP_SEARCH'
	if (name === 'list_dir' || name === 'find_by_name' || name === 'Glob' || name === 'LS') return 'LIST_DIRECTORY'
	return 'OTHER'
}

const READ_TOOL_NAMES = new Set(['view_file', 'read_file', 'Read'])
const WRITE_TOOL_NAMES = new Set([
	'replace_file_content', 'multi_replace_file_content', 'write_to_file',
	'edit_file', 'write_file', 'Edit', 'Write', 'MultiEdit',
	'apply_patch', 'str_replace_editor', 'create_file'
])

function countTextLines(value) {
	if (typeof value !== 'string' || value.length === 0) return 0
	return value.split(/\r?\n/).length
}

function estimateToolTouchedLoc(toolName, args) {
	if (!args || typeof args !== 'object') return 0
	if (toolName === 'apply_patch') {
		const patchText = args.patch || args.input || args.raw || ''
		if (typeof patchText !== 'string' || !patchText) return 0
		let lines = 0
		for (const line of patchText.split(/\r?\n/)) {
			if (line.startsWith('+') && !line.startsWith('+++')) lines++
		}
		return lines
	}
	if (Array.isArray(args.Edits)) {
		return args.Edits.reduce((sum, edit) => {
			if (!edit || typeof edit !== 'object') return sum
			const rep = countTextLines(edit.Replacement ?? edit.new_string ?? '')
			const tgt = countTextLines(edit.Target ?? edit.old_string ?? '')
			return sum + (rep > 0 ? rep : tgt)
		}, 0)
	}
	if (Array.isArray(args.ReplacementChunks)) {
		return args.ReplacementChunks.reduce((sum, chunk) => {
			if (!chunk || typeof chunk !== 'object') return sum
			const rep = countTextLines(chunk.ReplacementContent ?? '')
			const tgt = countTextLines(chunk.TargetContent ?? '')
			return sum + (rep > 0 ? rep : tgt)
		}, 0)
	}
	const createdText = args.CodeContent ?? args.Content ?? args.content ?? args.file_text
	if (typeof createdText === 'string' && (toolName === 'write_file' || toolName === 'write_to_file' || toolName === 'Write' || toolName === 'create_file')) {
		return countTextLines(createdText)
	}
	const repText = args.Replacement ?? args.ReplacementContent ?? args.new_string ?? args.new_str ?? ''
	const tgtText = args.Target ?? args.TargetContent ?? args.old_string ?? args.old_str ?? ''
	const repLines = countTextLines(repText)
	return repLines > 0 ? repLines : countTextLines(tgtText)
}

function extractStepNativeUsage(step) {
	const u = step?.usage && typeof step.usage === 'object' ? step.usage : step
	if (!u || typeof u !== 'object') return null

	const rawInput = u.input_tokens ?? u.inputTokens ?? u.prompt_tokens ?? u.promptTokens
	const cacheRead = u.cache_read_tokens ?? u.cache_read_input_tokens ?? u.cached_input_tokens ?? u.input_tokens_details?.cached_tokens ?? 0
	const cacheCreate = u.cache_creation_tokens ?? u.cache_creation_input_tokens ?? 0
	const rawOutput = u.output_tokens ?? u.outputTokens ?? u.completion_tokens ?? u.completionTokens
	const rawReasoning = u.thinking_tokens ?? u.reasoning_tokens ?? u.reasoning_output_tokens ?? u.thoughts_token_count ?? u.output_tokens_details?.reasoning_tokens

	const hasInput = typeof rawInput === 'number' && Number.isFinite(rawInput)
	const hasOutput = typeof rawOutput === 'number' && Number.isFinite(rawOutput)
	const hasReasoning = typeof rawReasoning === 'number' && Number.isFinite(rawReasoning)
	if (!hasInput && !hasOutput && !hasReasoning) return null

	const isOpenAiShape = step.usageKind === 'openai' || u.cached_input_tokens !== undefined || u.input_tokens_details !== undefined || u.reasoning_output_tokens !== undefined
	const inputVal = hasInput ? rawInput : 0
	const cachedVal = Number.isFinite(cacheRead) ? cacheRead : 0
	const cacheCreateVal = Number.isFinite(cacheCreate) ? cacheCreate : 0

	const totalInput = isOpenAiShape
		? inputVal
		: inputVal + cachedVal + cacheCreateVal
	const uncachedInput = isOpenAiShape
		? Math.max(0, inputVal - cachedVal)
		: inputVal

	return {
		hasInput,
		hasOutput,
		hasReasoning,
		totalInput,
		uncachedInput,
		cachedInput: cachedVal,
		cacheCreation: cacheCreateVal,
		output: hasOutput ? rawOutput : 0,
		reasoning: hasReasoning ? rawReasoning : 0,
		isOpenAiShape
	}
}

/**
 * Analyzes parsed session steps to compute token totals, reasoning breakdown,
 * cumulative multi-turn API-billed input context, category splits, MCP usage, touched LOC, and spikes.
 */
export function analyzeSession(steps, conversationId, mtime = new Date(), previewProject = 'Unknown') {
	let totalChars = 0
	let inputChars = 0
	let outputChars = 0
	let reasoningChars = 0

	let runningContextChars = 0
	let hybridRunningContextTokens = 0
	let estimatedCumulativeInputTokens = 0
	let hybridCumulativeInputTokens = 0
	let modelTurns = 0
	let touchedLoc = 0

	const nativeUsage = {
		hasNativeUsage: false,
		inputTokens: 0,
		uncachedInputTokens: 0,
		cachedInputTokens: 0,
		cacheCreationTokens: 0,
		outputTokens: 0,
		reasoningTokens: 0,
		reportedCalls: 0
	}

	const categories = {
		USER_INPUT: { count: 0, chars: 0, tokens: 0, label: 'User Prompts' },
		PLANNER_RESPONSE: { count: 0, chars: 0, tokens: 0, label: 'Assistant / Model' },
		REASONING: { count: 0, chars: 0, tokens: 0, label: 'Reasoning / Thinking' },
		VIEW_FILE: { count: 0, chars: 0, tokens: 0, label: 'view_file / read_file' },
		MCP_TOOL: { count: 0, chars: 0, tokens: 0, label: 'MCP Tools' },
		CODE_ACTION: { count: 0, chars: 0, tokens: 0, label: 'Code Edit / Write' },
		RUN_COMMAND: { count: 0, chars: 0, tokens: 0, label: 'run_command Outputs' },
		GREP_SEARCH: { count: 0, chars: 0, tokens: 0, label: 'grep_search Outputs' },
		LIST_DIRECTORY: { count: 0, chars: 0, tokens: 0, label: 'list_dir Outputs' },
		CONVERSATION_HISTORY: { count: 0, chars: 0, tokens: 0, label: 'Injected History' },
		SYSTEM_MESSAGE: { count: 0, chars: 0, tokens: 0, label: 'System Notifications' },
		OTHER: { count: 0, chars: 0, tokens: 0, label: 'Other Metadata' }
	}

	const spikes = []
	const userPrompts = []
	const filesViewed = new Map()
	const filesModified = new Map()
	const mcpCalls = { inspectProject: 0, validateCode: 0, otherMcp: 0, total: 0 }
	let sessionTitle = ''
	let detectedProject = previewProject
	const pendingToolCalls = []

	steps.forEach(step => {
		const type = step.type || 'OTHER'
		const { fullText: content, responseText, thinkingText } = resolveStepContentParts(step)

		if (detectedProject === 'Unknown' && content) {
			const m1 = content.match(/\[URI\] -> \[CorpusName\]:\s*\n([^\s\n\r]+)\s*->/)
			if (m1) detectedProject = basename(m1[1])
			else {
				const m2 = content.match(/\/Desktop\/projects\/([a-zA-Z0-9_-]+)/)
				if (m2) detectedProject = m2[1]
			}
		}

		if (type === 'USER_INPUT' && content) {
			const promptText = normalizePromptTitle(content)
			if (!sessionTitle && promptText) sessionTitle = promptText
			const timeStr = step.created_at ? formatDateTime(new Date(step.created_at)) : ''
			userPrompts.push({ step: step.step_index, text: promptText, time: timeStr })
		} else if (!sessionTitle && type === 'SYSTEM_MESSAGE' && content) {
			const subPrompt = extractSubagentPromptFromSystemMessage(content)
			if (subPrompt) sessionTitle = normalizePromptTitle(subPrompt)
		}

		if (step.tool_calls && Array.isArray(step.tool_calls)) {
			step.tool_calls.forEach(tc => {
				pendingToolCalls.push(tc)
				let args = tc.args
				if (!args && typeof tc.arguments === 'string' && tc.arguments.trim().startsWith('{')) {
					try { args = JSON.parse(tc.arguments) } catch { /* keep unparsed string arguments */ }
				}
				args = args || {}

				let toolName = tc.name || ''
				if (toolName === 'call_mcp_tool') toolName = cleanString(args.ToolName)
				const normalizedMcpName = toolName.replace(/^mcp__[^_]+__/, '')
				if (normalizedMcpName === 'katlux_inspect_project') {
					mcpCalls.inspectProject++
					mcpCalls.total++
				} else if (normalizedMcpName === 'katlux_validate_code') {
					mcpCalls.validateCode++
					mcpCalls.total++
				} else if (tc.name === 'call_mcp_tool' || normalizedMcpName.startsWith('katlux_') || toolName.startsWith('mcp_')) {
					mcpCalls.otherMcp++
					mcpCalls.total++
				}

				const readPath = args.AbsolutePath || args.Path || args.path || args.file_path
				const writePath = args.TargetFile || args.Path || args.path || args.file_path

				if (READ_TOOL_NAMES.has(tc.name) && readPath && !isInternalArtifactPath(readPath)) {
					const fn = basename(cleanString(readPath))
					if (fn) filesViewed.set(fn, (filesViewed.get(fn) || 0) + 1)
				} else if (WRITE_TOOL_NAMES.has(tc.name)) {
					const patchPath = tc.name === 'apply_patch' ? 'apply_patch' : ''
					const effectiveWritePath = writePath || patchPath
					if (effectiveWritePath && !isInternalArtifactPath(effectiveWritePath)) {
						if (writePath) {
							const fn = basename(cleanString(writePath))
							if (fn) filesModified.set(fn, (filesModified.get(fn) || 0) + 1)
						}
						touchedLoc += estimateToolTouchedLoc(tc.name, args)
					}
				}
			})
		}

		const chars = content.length
		const tokens = estimateTokens(chars)
		totalChars += chars

		const stepNative = extractStepNativeUsage(step)
		if (stepNative) {
			nativeUsage.hasNativeUsage = true
			nativeUsage.reportedCalls++
			nativeUsage.inputTokens += stepNative.totalInput
			nativeUsage.uncachedInputTokens += stepNative.uncachedInput
			nativeUsage.cachedInputTokens += stepNative.cachedInput
			nativeUsage.cacheCreationTokens += stepNative.cacheCreation
			nativeUsage.outputTokens += stepNative.output
			nativeUsage.reasoningTokens += stepNative.reasoning
		}

		let spikeType = type
		if (type === 'PLANNER_RESPONSE') {
			modelTurns++
			const turnEstimatedInput = estimateTokens(runningContextChars)
			estimatedCumulativeInputTokens += turnEstimatedInput

			if (stepNative?.hasInput) {
				hybridCumulativeInputTokens += stepNative.totalInput
				hybridRunningContextTokens = stepNative.totalInput
			} else {
				hybridCumulativeInputTokens += hybridRunningContextTokens
			}

			const stepOutputChars = responseText.length
			const stepThinkingChars = thinkingText.length
			outputChars += stepOutputChars
			reasoningChars += stepThinkingChars

			const stepOutputTokens = estimateTokens(stepOutputChars)
			runningContextChars += stepOutputChars
			hybridRunningContextTokens += stepNative?.hasOutput ? stepNative.output : stepOutputTokens

			categories.PLANNER_RESPONSE.count++
			categories.PLANNER_RESPONSE.chars += stepOutputChars
			categories.PLANNER_RESPONSE.tokens += stepOutputTokens

			if (stepThinkingChars > 0 || stepNative?.hasReasoning) {
				const stepReasoningTokens = stepThinkingChars > 0 ? estimateTokens(stepThinkingChars) : stepNative.reasoning
				categories.REASONING.count++
				categories.REASONING.chars += stepThinkingChars
				categories.REASONING.tokens += stepReasoningTokens
			}
		} else if (type === 'REASONING') {
			const stepThinkingChars = thinkingText.length
			reasoningChars += stepThinkingChars
			const stepReasoningTokens = stepThinkingChars > 0 ? estimateTokens(stepThinkingChars) : (stepNative?.reasoning || 0)
			categories.REASONING.count++
			categories.REASONING.chars += stepThinkingChars
			categories.REASONING.tokens += stepReasoningTokens
		} else {
			inputChars += chars
			runningContextChars += chars
			hybridRunningContextTokens += tokens

			let catType = type
			if (type === 'READ_FILE') catType = 'VIEW_FILE'
			if (type === 'MCP_TOOL' || type === 'CALL_MCP_TOOL') catType = 'MCP_TOOL'
			if (type === 'GENERIC') {
				const correspondingTool = pendingToolCalls.shift()
				catType = correspondingTool ? mapGenericToolCategory(correspondingTool.name || '') : 'OTHER'
				if (catType !== 'OTHER') spikeType = `${type} (${catType})`
			}

			const cat = categories[catType] || categories.OTHER
			cat.count++
			cat.chars += chars
			cat.tokens += tokens
		}

		spikes.push({
			step_index: step.step_index,
			type: spikeType,
			tokens,
			chars,
			preview: content.replace(/[\r\n\t]+/g, ' ').slice(0, 80).trim()
		})
	})

	// Check Codex session-level cumulative usage attachment when per-step usage wasn't complete
	const codexTotal = steps?._codexTotalUsage
	if (codexTotal && typeof codexTotal === 'object') {
		nativeUsage.hasNativeUsage = true
		nativeUsage.inputTokens = codexTotal.input_tokens || nativeUsage.inputTokens
		nativeUsage.cachedInputTokens = codexTotal.cached_input_tokens || nativeUsage.cachedInputTokens
		nativeUsage.uncachedInputTokens = Math.max(0, nativeUsage.inputTokens - nativeUsage.cachedInputTokens)
		nativeUsage.outputTokens = codexTotal.output_tokens || nativeUsage.outputTokens
		nativeUsage.reasoningTokens = codexTotal.reasoning_output_tokens || nativeUsage.reasoningTokens
		if (nativeUsage.reportedCalls === 0) nativeUsage.reportedCalls = Math.max(1, modelTurns)
	}

	const inputTokens = estimateTokens(inputChars)
	if (modelTurns === 0) {
		estimatedCumulativeInputTokens = inputTokens
		hybridCumulativeInputTokens = inputTokens
	}

	const outputTokens = estimateTokens(outputChars)
	const reasoningTokens = reasoningChars > 0
		? estimateTokens(reasoningChars)
		: nativeUsage.reasoningTokens

	const cumulativeInputTokens = codexTotal && typeof codexTotal.input_tokens === 'number'
		? codexTotal.input_tokens
		: (nativeUsage.hasNativeUsage && nativeUsage.inputTokens > 0
			? hybridCumulativeInputTokens
			: estimatedCumulativeInputTokens)

	const contextAmplification = inputTokens > 0
		? Number((cumulativeInputTokens / inputTokens).toFixed(2))
		: 1
	const turnCount = modelTurns > 0 ? modelTurns : userPrompts.length

	spikes.sort((a, b) => b.tokens - a.tokens)
	return {
		conversationId,
		project: detectedProject,
		sessionTitle: sessionTitle || '(no title)',
		mtime,
		weekKey: getWeekKey(mtime),
		totalSteps: steps.length,
		turnCount,
		modelTurns,
		userTurns: userPrompts.length,
		totalChars,
		totalTokens: estimateTokens(totalChars),
		inputTokens,
		outputTokens,
		reasoningTokens,
		cumulativeInputTokens,
		estimatedCumulativeInputTokens,
		contextAmplification,
		nativeUsage,
		touchedLoc,
		categories,
		mcpCalls,
		spikes: spikes.slice(0, 5),
		userPrompts,
		topViewedFiles: [...filesViewed.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
		topModifiedFiles: [...filesModified.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
		allFilesViewed: filesViewed,
		allFilesModified: filesModified
	}
}

