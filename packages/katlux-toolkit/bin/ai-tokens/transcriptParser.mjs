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

/** Resolves normalized text payload for a parsed step to estimate BPE tokens consistently. */
export function resolveStepContent(step) {
	if (!step) return ''
	const type = step.type || 'OTHER'
	if (type === 'PLANNER_RESPONSE') {
		const parts = []
		if (typeof step.content === 'string' && step.content) parts.push(step.content)
		else if (step.content && typeof step.content !== 'string') parts.push(JSON.stringify(step.content))
		if (step.thinking && typeof step.thinking === 'string') parts.push(step.thinking)
		if (step.tool_calls) parts.push(JSON.stringify(step.tool_calls))
		return parts.join('\n')
	}
	if (typeof step.content === 'string') return step.content
	if (step.tool_calls) return JSON.stringify(step.tool_calls)
	if (step.content) return JSON.stringify(step.content)
	return ''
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
	if (toolName === 'read_file' || toolName === 'view_file') return 'VIEW_FILE'
	if (toolName === 'run_command' || toolName === 'manage_task') return 'RUN_COMMAND'
	if (['edit_file', 'write_file', 'replace_file_content', 'multi_replace_file_content', 'write_to_file'].includes(toolName)) {
		return 'CODE_ACTION'
	}
	if (toolName === 'call_mcp_tool' || toolName.startsWith('mcp_') || toolName.startsWith('katlux_')) return 'MCP_TOOL'
	if (toolName === 'grep_search') return 'GREP_SEARCH'
	if (toolName === 'list_dir' || toolName === 'find_by_name') return 'LIST_DIRECTORY'
	return 'OTHER'
}

/**
 * Analyzes parsed session steps to compute token totals, category splits, MCP usage, and spikes.
 */
export function analyzeSession(steps, conversationId, mtime = new Date(), previewProject = 'Unknown') {
	let totalChars = 0
	let inputChars = 0
	let outputChars = 0

	const categories = {
		USER_INPUT: { count: 0, chars: 0, tokens: 0, label: 'User Prompts' },
		PLANNER_RESPONSE: { count: 0, chars: 0, tokens: 0, label: 'Assistant / Model' },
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
		const content = resolveStepContent(step)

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

				let toolName = tc.name
				if (tc.name === 'call_mcp_tool') toolName = cleanString(args.ToolName)
				if (toolName === 'katlux_inspect_project') {
					mcpCalls.inspectProject++
					mcpCalls.total++
				} else if (toolName === 'katlux_validate_code') {
					mcpCalls.validateCode++
					mcpCalls.total++
				} else if (tc.name === 'call_mcp_tool' || (toolName && toolName.startsWith('katlux_'))) {
					mcpCalls.otherMcp++
					mcpCalls.total++
				}

				const readPath = args.AbsolutePath || args.Path || args.path || args.file_path
				const writePath = args.TargetFile || args.Path || args.path || args.file_path

				if ((tc.name === 'view_file' || tc.name === 'read_file') && readPath && !isInternalArtifactPath(readPath)) {
					const fn = basename(cleanString(readPath))
					if (fn) filesViewed.set(fn, (filesViewed.get(fn) || 0) + 1)
				} else if (
					['replace_file_content', 'multi_replace_file_content', 'write_to_file', 'edit_file', 'write_file'].includes(tc.name) &&
					writePath &&
					!isInternalArtifactPath(writePath)
				) {
					const fn = basename(cleanString(writePath))
					if (fn) filesModified.set(fn, (filesModified.get(fn) || 0) + 1)
				}
			})
		}

		const chars = content.length
		const tokens = estimateTokens(chars)
		totalChars += chars
		if (type === 'PLANNER_RESPONSE') outputChars += chars
		else inputChars += chars

		let catType = type
		if (type === 'READ_FILE') catType = 'VIEW_FILE'
		if (type === 'MCP_TOOL' || type === 'CALL_MCP_TOOL') catType = 'MCP_TOOL'
		if (type === 'GENERIC') {
			const correspondingTool = pendingToolCalls.shift()
			catType = correspondingTool ? mapGenericToolCategory(correspondingTool.name || '') : 'OTHER'
		}

		const cat = categories[catType] || categories.OTHER
		cat.count++
		cat.chars += chars
		cat.tokens += tokens

		spikes.push({
			step_index: step.step_index,
			type: type === 'GENERIC' && catType !== 'OTHER' ? `${type} (${catType})` : type,
			tokens,
			chars,
			preview: content.replace(/[\r\n\t]+/g, ' ').slice(0, 80).trim()
		})
	})

	spikes.sort((a, b) => b.tokens - a.tokens)
	return {
		conversationId,
		project: detectedProject,
		sessionTitle: sessionTitle || '(no title)',
		mtime,
		weekKey: getWeekKey(mtime),
		totalSteps: steps.length,
		totalChars,
		totalTokens: estimateTokens(totalChars),
		inputTokens: estimateTokens(inputChars),
		outputTokens: estimateTokens(outputChars),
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

