import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { estimateTokens, getWeekKey } from '../formatAndDates.mjs'
import { analyzeSession } from '../transcriptParser.mjs'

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

/**
 * Discovers OpenAI Codex CLI `.jsonl` session transcripts under `CODEX_SESSIONS_DIR`.
 */
export function getConversations(sessionsDir = getCodexSessionsDir()) {
	if (!existsSync(sessionsDir)) return []

	const results = collectJsonlFiles(sessionsDir).map(filePath => {
		const stat = statSync(filePath)
		return {
			id: basename(filePath, '.jsonl'),
			path: filePath,
			createdAt: stat.birthtimeMs ? new Date(stat.birthtimeMs) : stat.mtime,
			lastActive: stat.mtime,
			mtime: stat.mtime,
			weekKey: getWeekKey(stat.mtime)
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
	const estimatedTokens = estimateTokens(rawSize)
	const matchesSearch = searchQuery ? raw.toLowerCase().includes(searchQuery.toLowerCase()) : false

	let project = 'Unknown'
	let fullTitle = ''

	for (const line of raw.split('\n')) {
		if (!line.trim()) continue
		try {
			const entry = JSON.parse(line)
			const payload = entry.payload || entry
			if (entry.type === 'session_meta' && payload.cwd) {
				project = basename(payload.cwd)
			}
			if (!fullTitle && entry.type === 'response_item' && payload.role === 'user') {
				const text = extractText(payload.content).replace(/[\r\n\t]+/g, ' ').trim()
				if (text) fullTitle = text
			}
			if (project !== 'Unknown' && fullTitle) break
		} catch {
			// Skip malformed lines
		}
	}

	const title = fullTitle
		? (fullTitle.length > 32 ? fullTitle.slice(0, 31) + '…' : fullTitle)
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
					steps.push({
						step_index: idx + 1,
						type: 'PLANNER_RESPONSE',
						content: extractText(payload.content),
						created_at: createdAt
					})
				} else if (payload.type === 'function_call') {
					steps.push({
						step_index: idx + 1,
						type: 'PLANNER_RESPONSE',
						content: '',
						tool_calls: [{ name: payload.name || 'unknown_tool', arguments: payload.arguments || '' }],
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

