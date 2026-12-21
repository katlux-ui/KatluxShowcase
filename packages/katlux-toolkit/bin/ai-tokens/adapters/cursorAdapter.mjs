import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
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

export const getCursorProjectsDir = () =>
	process.env.CURSOR_PROJECTS_DIR || join(homedir(), '.cursor', 'projects')

function projectFromSlug(slug) {
	if (!slug) return 'Unknown'
	const parts = slug.split('-').filter(Boolean)
	return parts[parts.length - 1] || slug
}

function extractText(content) {
	if (typeof content === 'string') return content
	if (!Array.isArray(content)) return ''
	return content
		.filter(b => b && (b.type === 'text' || typeof b.text === 'string'))
		.map(b => b.text || '')
		.join('\n')
}

function extractThinking(content, entry, msg) {
	const parts = []
	if (Array.isArray(content)) {
		for (const b of content) {
			if (!b) continue
			if ((b.type === 'thinking' || b.type === 'reasoning') && typeof (b.thinking ?? b.text) === 'string') {
				const txt = b.thinking ?? b.text
				if (txt) parts.push(txt)
			}
		}
	}
	const fallback = msg?.thinking || entry?.thinking || msg?.reasoning || entry?.reasoning
	if (parts.length === 0 && typeof fallback === 'string' && fallback) {
		parts.push(fallback)
	}
	return parts.join('\n')
}

function extractToolCalls(content) {
	if (!Array.isArray(content)) return undefined
	const calls = content
		.filter(b => b && (b.type === 'tool_use' || b.type === 'tool_call'))
		.map(b => ({
			name: b.name || 'unknown_tool',
			arguments: b.input ? JSON.stringify(b.input) : (b.arguments || '')
		}))
	return calls.length > 0 ? calls : undefined
}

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

/**
 * Discovers Cursor agent transcript `.jsonl` files under `CURSOR_PROJECTS_DIR`.
 */
export function getConversations(projectsDir = getCursorProjectsDir()) {
	if (!existsSync(projectsDir)) return []

	const results = []
	for (const pDir of readdirSync(projectsDir, { withFileTypes: true })) {
		if (!pDir.isDirectory() || pDir.name.startsWith('.')) continue
		const fullProjectDir = join(projectsDir, pDir.name)
		const transcriptDir = existsSync(join(fullProjectDir, 'agent-transcripts'))
			? join(fullProjectDir, 'agent-transcripts')
			: fullProjectDir

		for (const filePath of collectJsonlFiles(transcriptDir)) {
			const stat = statSync(filePath)
			const lastActive = stat.mtime
			results.push({
				id: basename(filePath, '.jsonl'),
				path: filePath,
				createdAt: resolveConversationCreatedAt(filePath, stat, lastActive),
				lastActive,
				mtime: lastActive,
				weekKey: getWeekKey(lastActive),
				project: projectFromSlug(pDir.name)
			})
		}
	}

	return results.sort((a, b) => b.lastActive.getTime() - a.lastActive.getTime())
}

/**
 * Fast preview metadata extractor for a Cursor `.jsonl` transcript file.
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

	const parentName = basename(dirname(filePath))
	const projectSlug = parentName === 'agent-transcripts'
		? basename(dirname(dirname(filePath)))
		: parentName
	let project = projectFromSlug(projectSlug)
	let fullTitle = ''
	let totalChars = 0

	for (const line of raw.split('\n')) {
		if (!line.trim()) continue
		try {
			const entry = JSON.parse(line)
			if (entry.cwd && project === 'Unknown') project = basename(entry.cwd)
			const msg = entry.message || {}
			const role = entry.role || msg.role || entry.type
			const content = msg.content ?? entry.content ?? entry.text ?? ''
			if (role === 'user') {
				const text = extractText(content)
				totalChars += text.length
				if (!fullTitle && text) {
					fullTitle = normalizePromptTitle(text)
				}
			} else if (role === 'assistant') {
				const thinking = extractThinking(content, entry, msg)
				const step = {
					type: 'PLANNER_RESPONSE',
					content: extractText(content),
					...(thinking ? { thinking } : {}),
					tool_calls: extractToolCalls(content)
				}
				totalChars += resolveStepContent(step).length
			} else if (role === 'tool' || role === 'tool_result') {
				const toolContent = typeof content === 'string' ? content : JSON.stringify(content)
				totalChars += toolContent.length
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
 * Parses a Cursor `.jsonl` transcript into the shared step format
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
			const msg = entry.message || {}
			const role = entry.role || msg.role || entry.type
			const content = msg.content ?? entry.content ?? entry.text ?? ''
			const createdAt = entry.timestamp || entry.createdAt || undefined

			if (role === 'user') {
				steps.push({
					step_index: idx + 1,
					type: 'USER_INPUT',
					content: extractText(content),
					created_at: createdAt
				})
			} else if (role === 'assistant') {
				const thinking = extractThinking(content, entry, msg)
				const usage = msg.usage || entry.usage || undefined
				steps.push({
					step_index: idx + 1,
					type: 'PLANNER_RESPONSE',
					content: extractText(content),
					...(thinking ? { thinking } : {}),
					tool_calls: extractToolCalls(content),
					...(usage ? { usage } : {}),
					created_at: createdAt
				})
			} else if (role === 'tool' || role === 'tool_result') {
				steps.push({
					step_index: idx + 1,
					type: 'TOOL_RESULT',
					content: typeof content === 'string' ? content : JSON.stringify(content),
					created_at: createdAt
				})
			}
		} catch {
			// Skip malformed lines
		}
	})

	return steps
}

export const cursorAdapter = {
	name: 'cursor',
	displayName: 'Cursor',
	get emptyMessage() {
		return `No conversations found in ${getCursorProjectsDir()}`
	},
	getConversations: () => getConversations(),
	getConversationPreviewFast,
	parseTranscript,
	analyzeSession
}

