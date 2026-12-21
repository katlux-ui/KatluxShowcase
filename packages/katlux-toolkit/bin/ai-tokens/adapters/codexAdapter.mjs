import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import {
	estimateTokens,
	getWeekKey,
	normalizePromptTitle,
	TOPIC_COLUMN_WIDTH,
	truncateTopic
} from '../formatAndDates.mjs'
import {
	analyzeSession,
	resolveConversationCreatedAt,
	resolveStepContent
} from '../transcriptParser.mjs'

export const getCodexSessionsDir = () =>
	process.env.CODEX_SESSIONS_DIR || join(homedir(), '.codex', 'sessions')

function collectJsonlFiles(dir) {
	const files = []
	if (!existsSync(dir)) return files
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name)
		if (entry.isDirectory() && !entry.name.startsWith('.')) {
			files.push(...collectJsonlFiles(full))
		} else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
			files.push(full)
		}
	}
	return files
}

function extractText(content) {
	if (typeof content === 'string') return content
	if (!Array.isArray(content)) return ''
	return content
		.filter(b => b && (b.type === 'input_text' || b.type === 'output_text' || b.type === 'text' || typeof b.text === 'string'))
		.map(b => b.text || '')
		.join('\n')
}

function extractReasoningText(payload) {
	if (!payload || typeof payload !== 'object') return ''
	if (Array.isArray(payload.summary)) {
		const summaryText = payload.summary
			.map(item => (typeof item === 'string' ? item : (item?.text || item?.summary_text || '')))
			.filter(Boolean)
			.join('\n')
		if (summaryText) return summaryText
	} else if (typeof payload.summary === 'string' && payload.summary) {
		return payload.summary
	}
	const contentText = extractText(payload.content)
	if (contentText) return contentText
	return typeof payload.text === 'string' ? payload.text : ''
}

/**
 * Discovers OpenAI Codex CLI `.jsonl` session transcripts under `CODEX_SESSIONS_DIR`.
 */
export function getConversations(sessionsDir = getCodexSessionsDir()) {
	if (!existsSync(sessionsDir)) return []

	const results = collectJsonlFiles(sessionsDir).map(filePath => {
		const stat = statSync(filePath)
		const lastActive = stat.mtime
		return {
			id: basename(filePath, '.jsonl'),
			path: filePath,
			createdAt: resolveConversationCreatedAt(filePath, stat, lastActive),
			lastActive,
			mtime: lastActive,
			weekKey: getWeekKey(lastActive)
		}
	})

	return results.sort((a, b) => b.lastActive.getTime() - a.lastActive.getTime())
}

/**
 * Fast preview metadata extractor for a Codex `.jsonl` session file.
 */
export function getConversationPreviewFast(filePath, searchQuery = '') {
	if (!existsSync(filePath)) {
		return {
			title: '(Empty)',
			fullTitle: '',
			project: 'Unknown',
			estimatedTokens: 0,
			rawSize: 0,
			matchesSearch: false
		}
	}

	const raw = readFileSync(filePath, 'utf8')
	const rawSize = Buffer.byteLength(raw, 'utf8')
	if (rawSize === 0) {
		return {
			title: '(Empty)',
			fullTitle: '',
			project: 'Unknown',
			estimatedTokens: 0,
			rawSize: 0,
			matchesSearch: false
		}
	}

	const q = searchQuery ? String(searchQuery).toLowerCase() : ''
	const matchesSearch = q ? raw.toLowerCase().includes(q) : false

	let project = 'Unknown'
	let fullTitle = ''
	let totalChars = 0

	for (const line of raw.split('\n')) {
		if (!line.trim()) continue
		try {
			const entry = JSON.parse(line)
			const payload = entry.payload || entry
			if (entry.type === 'session_meta' && payload.cwd) {
				project = basename(payload.cwd)
			}
			if (entry.type === 'response_item') {
				if (payload.role === 'user') {
					const text = extractText(payload.content)
					totalChars += text.length
					if (!fullTitle && text) {
						fullTitle = normalizePromptTitle(text)
					}
				} else if (payload.role === 'assistant') {
					totalChars += extractText(payload.content).length
				} else if (payload.type === 'reasoning') {
					totalChars += extractReasoningText(payload).length
				} else if (payload.type === 'function_call') {
					const step = {
						type: 'PLANNER_RESPONSE',
						content: '',
						tool_calls: [{ name: payload.name || 'unknown_tool', arguments: payload.arguments || '' }]
					}
					totalChars += resolveStepContent(step).length
				} else if (payload.type === 'function_call_output') {
					const out = typeof payload.output === 'string' ? payload.output : JSON.stringify(payload.output ?? '')
					totalChars += out.length
				}
			}
		} catch {
			// Skip malformed lines
		}
	}

	const estimatedTokens = estimateTokens(totalChars)
	const title = fullTitle
		? truncateTopic(fullTitle, TOPIC_COLUMN_WIDTH)
		: '(No user prompt)'

	return {
		title,
		fullTitle,
		project,
		estimatedTokens,
		rawSize,
		matchesSearch
	}
}

/**
 * Parses a Codex `.jsonl` session into the shared step format
 * consumed by `analyzeSession`.
 */
export function parseTranscript(filePath) {
	if (!existsSync(filePath)) return null
	const raw = readFileSync(filePath, 'utf8')
	const lines = raw.split('\n').filter(l => l.trim())
	const steps = []

	lines.forEach((line, idx) => {
		try {
			const entry = JSON.parse(line)
			const payload = entry.payload || entry
			const createdAt = entry.timestamp || undefined

			if (entry.type === 'response_item') {
				if (payload.role === 'user') {
					steps.push({
						step_index: idx + 1,
						type: 'USER_INPUT',
						content: extractText(payload.content),
						created_at: createdAt
					})
				} else if (payload.role === 'assistant') {
					const usage = entry.usage || payload.usage || undefined
					steps.push({
						step_index: idx + 1,
						type: 'PLANNER_RESPONSE',
						content: extractText(payload.content),
						...(usage ? { usage, usageKind: 'openai' } : {}),
						created_at: createdAt
					})
				} else if (payload.type === 'reasoning') {
					steps.push({
						step_index: idx + 1,
						type: 'REASONING',
						thinking: extractReasoningText(payload),
						content: '',
						created_at: createdAt
					})
				} else if (payload.type === 'function_call') {
					const usage = entry.usage || payload.usage || undefined
					steps.push({
						step_index: idx + 1,
						type: 'PLANNER_RESPONSE',
						content: '',
						tool_calls: [{ name: payload.name || 'unknown_tool', arguments: payload.arguments || '' }],
						...(usage ? { usage, usageKind: 'openai' } : {}),
						created_at: createdAt
					})
				} else if (payload.type === 'function_call_output') {
					steps.push({
						step_index: idx + 1,
						type: 'TOOL_RESULT',
						content: typeof payload.output === 'string' ? payload.output : JSON.stringify(payload.output ?? ''),
						created_at: createdAt
					})
				}
			} else if (entry.type === 'event_msg' && payload.type === 'token_count' && payload.info) {
				if (payload.info.last_token_usage) {
					for (let sIdx = steps.length - 1; sIdx >= 0; sIdx--) {
						if (steps[sIdx].type === 'PLANNER_RESPONSE' && !steps[sIdx].usage) {
							steps[sIdx].usage = payload.info.last_token_usage
							steps[sIdx].usageKind = 'openai'
							break
						}
					}
				}
				if (payload.info.total_token_usage) {
					Object.defineProperty(steps, '_codexTotalUsage', {
						value: payload.info.total_token_usage,
						configurable: true,
						writable: true
					})
				}
			}
		} catch {
			// Skip malformed lines
		}
	})

	return steps
}

export const codexAdapter = {
	name: 'codex',
	displayName: 'Codex',
	get emptyMessage() {
		return `No conversations found in ${getCodexSessionsDir()}`
	},
	getConversations: () => getConversations(),
	getConversationPreviewFast,
	parseTranscript,
	analyzeSession
}

