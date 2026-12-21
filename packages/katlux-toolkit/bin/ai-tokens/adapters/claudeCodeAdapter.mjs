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

export const getClaudeProjectsDir = () =>
	process.env.CLAUDE_PROJECTS_DIR || join(homedir(), '.claude', 'projects')

/**
 * Extracts a readable project name from a Claude Code project directory slug
 * (e.g. `-home-user-projects-MyApp` -> `MyApp`).
 */
function projectFromSlug(slug) {
	if (!slug) return 'Unknown'
	const parts = slug.split('-').filter(Boolean)
	return parts[parts.length - 1] || slug
}

/**
 * Extracts plain text from a Claude Code message content field
 * (which may be a string or an array of content blocks).
 */
function extractTextFromContent(content) {
	if (typeof content === 'string') return content
	if (!Array.isArray(content)) return ''
	return content
		.filter(block => block && (block.type === 'text' || typeof block.text === 'string'))
		.map(block => block.text || '')
		.join('\n')
}

/**
 * Extracts thinking/reasoning text from Claude Code content blocks or message fields.
 */
function extractThinkingFromContent(content, entry, msg) {
	const parts = []
	if (Array.isArray(content)) {
		for (const block of content) {
			if (!block) continue
			if (block.type === 'thinking' && typeof block.thinking === 'string' && block.thinking) {
				parts.push(block.thinking)
			} else if (block.type === 'reasoning' && typeof (block.thinking ?? block.text) === 'string') {
				const txt = block.thinking ?? block.text
				if (txt) parts.push(txt)
			}
		}
	}
	const fallback = msg?.thinking || entry?.thinking
	if (parts.length === 0 && typeof fallback === 'string' && fallback) {
		parts.push(fallback)
	}
	return parts.join('\n')
}

/**
 * Extracts tool_use blocks from a Claude Code assistant message content array.
 */
function extractToolCalls(content) {
	if (!Array.isArray(content)) return undefined
	const calls = content
		.filter(block => block && block.type === 'tool_use')
		.map(block => ({
			name: block.name || 'unknown_tool',
			arguments: block.input ? JSON.stringify(block.input) : ''
		}))
	return calls.length > 0 ? calls : undefined
}

/**
 * Discovers Claude Code `.jsonl` session transcripts under `CLAUDE_PROJECTS_DIR`.
 */
export function getConversations(projectsDir = getClaudeProjectsDir()) {
	if (!existsSync(projectsDir)) return []

	const results = []
	const projectDirs = readdirSync(projectsDir, { withFileTypes: true })

	for (const pDir of projectDirs) {
		if (!pDir.isDirectory() || pDir.name.startsWith('.')) continue
		const fullProjectDir = join(projectsDir, pDir.name)
		const files = readdirSync(fullProjectDir, { withFileTypes: true })

		for (const f of files) {
			if (!f.isFile() || !f.name.endsWith('.jsonl')) continue
			const filePath = join(fullProjectDir, f.name)
			const stat = statSync(filePath)
			const lastActive = stat.mtime
			results.push({
				id: f.name.replace(/\.jsonl$/, ''),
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
 * Fast preview metadata extractor for a Claude Code `.jsonl` transcript file.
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

	let fullTitle = ''
	let project = projectFromSlug(basename(dirname(filePath)))
	let totalChars = 0

	for (const line of raw.split('\n')) {
		if (!line.trim()) continue
		try {
			const entry = JSON.parse(line)
			if (entry.cwd && project === 'Unknown') {
				project = basename(entry.cwd)
			}
			const msg = entry.message || {}
			const role = msg.role || entry.type
			if (role === 'user' || entry.type === 'user') {
				const text = extractTextFromContent(msg.content ?? entry.content)
				const hasToolResult = Array.isArray(msg.content) && msg.content.some(b => b?.type === 'tool_result')
				const stepContent = text || (hasToolResult ? JSON.stringify(msg.content) : '')
				totalChars += stepContent.length
				if (!fullTitle && text) {
					fullTitle = normalizePromptTitle(text)
				}
			} else if (role === 'assistant' || entry.type === 'assistant') {
				const rawContent = msg.content ?? entry.content
				const step = {
					type: 'PLANNER_RESPONSE',
					content: extractTextFromContent(rawContent),
					thinking: extractThinkingFromContent(rawContent, entry, msg) || undefined,
					tool_calls: extractToolCalls(msg.content)
				}
				totalChars += resolveStepContent(step).length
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
 * Parses a Claude Code `.jsonl` transcript into the shared step format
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
			const role = msg.role || entry.type
			const createdAt = entry.timestamp || entry.createdAt || undefined

			if (role === 'user' || entry.type === 'user') {
				const text = extractTextFromContent(msg.content ?? entry.content)
				const hasToolResult = Array.isArray(msg.content) && msg.content.some(b => b?.type === 'tool_result')
				steps.push({
					step_index: idx + 1,
					type: hasToolResult && !text ? 'TOOL_RESULT' : 'USER_INPUT',
					content: text || (hasToolResult ? JSON.stringify(msg.content) : ''),
					created_at: createdAt
				})
			} else if (role === 'assistant' || entry.type === 'assistant') {
				const rawContent = msg.content ?? entry.content
				const text = extractTextFromContent(rawContent)
				const thinking = extractThinkingFromContent(rawContent, entry, msg)
				const toolCalls = extractToolCalls(msg.content)
				const usage = msg.usage || entry.usage || undefined
				steps.push({
					step_index: idx + 1,
					type: 'PLANNER_RESPONSE',
					content: text,
					...(thinking ? { thinking } : {}),
					tool_calls: toolCalls,
					...(usage ? { usage } : {}),
					created_at: createdAt
				})
			}
		} catch {
			// Skip malformed lines
		}
	})

	return steps
}

export const claudeCodeAdapter = {
	name: 'claude-code',
	displayName: 'Claude Code',
	get emptyMessage() {
		return `No conversations found in ${getClaudeProjectsDir()}`
	},
	getConversations: () => getConversations(),
	getConversationPreviewFast,
	parseTranscript,
	analyzeSession
}

