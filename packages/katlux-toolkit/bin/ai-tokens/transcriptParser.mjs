import { existsSync, readdirSync, statSync, readFileSync, openSync, readSync, closeSync } from 'node:fs'
import { join, basename } from 'node:path'
import {
	BRAIN_DIRS,
	cleanString,
	estimateTokens,
	formatDateTime,
	getWeekKey
} from './formatAndDates.mjs'

/**
 * Performs fast 16KB header inspection of a conversation transcript without loading the full JSONL.
 */
export function getConversationPreviewFast(dirPath, searchQuery = '') {
	const pFull = join(dirPath, '.system_generated/logs/transcript_full.jsonl')
	const pNorm = join(dirPath, '.system_generated/logs/transcript.jsonl')
	const p = existsSync(pFull) ? pFull : pNorm
	if (!existsSync(p)) return { project: 'Unknown', title: '(empty transcript)', fullTitle: '', rawSize: 0, estimatedTokens: 0, matchesSearch: false, stepsCount: 0 }

	try {
		const stat = statSync(p)
		if (stat.size === 0) return { project: 'Unknown', title: '(empty transcript)', fullTitle: '', rawSize: 0, estimatedTokens: 0, matchesSearch: false, stepsCount: 0 }

		let fd
		let chunk = ''
		try {
			fd = openSync(p, 'r')
			const buf = Buffer.alloc(16384)
			const bytesRead = readSync(fd, buf, 0, 16384, 0)
			closeSync(fd)
			chunk = buf.toString('utf-8', 0, bytesRead)
		} catch {
			if (fd !== undefined) try { closeSync(fd) } catch {}
		}

		let project = 'Unknown'
		const m1 = chunk.match(/\[URI\] -> \[CorpusName\]:\s*\n([^\s\n\r]+)\s*->/)
		if (m1) {
			project = basename(m1[1])
		} else {
			const m2 = chunk.match(/\/Desktop\/projects\/([a-zA-Z0-9_\-]+)/)
			if (m2) project = m2[1]
			else {
				const m3 = chunk.match(/\/projects\/([a-zA-Z0-9_\-]+)/)
				if (m3) project = m3[1]
			}
		}

		let title = '(no user prompt recorded)'
		const reqMatch = chunk.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/)
		if (reqMatch) {
			title = reqMatch[1].replace(/\\n/g, ' ').replace(/[\r\n\t]+/g, ' ').trim()
		} else {
			const contentMatch = chunk.match(/"type":"USER_INPUT"[\s\S]*?"content":"([^"]+)"/)
			if (contentMatch) title = contentMatch[1].replace(/\\n/g, ' ').replace(/[\r\n\t]+/g, ' ').trim()
		}

		let matchesSearch = false
		if (searchQuery) {
			matchesSearch = chunk.toLowerCase().includes(searchQuery)
		}

		const estimatedTokens = Math.ceil(stat.size / 3.75)
		const approxSteps = Math.max(1, Math.round(stat.size / 1450))

		return {
			project,
			title: title.slice(0, 42),
			fullTitle: title,
			rawSize: stat.size,
			estimatedTokens,
			matchesSearch,
			stepsCount: approxSteps
		}
	} catch {
		return { project: 'Unknown', title: '(read error)', fullTitle: '', rawSize: 0, estimatedTokens: 0, matchesSearch: false, stepsCount: 0 }
	}
}

/**
 * Lists all Antigravity conversation directories sorted newest-first by activity time.
 */
export function getConversations() {
	const validDirs = BRAIN_DIRS.filter(d => existsSync(d))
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
			const transcriptPath = join(dirPath, '.system_generated/logs/transcript.jsonl')
			const dirStat = statSync(dirPath)
			let lastActive = dirStat.mtime
			if (existsSync(transcriptPath)) {
				try {
					lastActive = statSync(transcriptPath).mtime
				} catch {}
			}
			results.push({
				id: e.name,
				path: dirPath,
				createdAt: dirStat.mtime,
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
		} catch {}
	}
	return steps
}

function resolveStepContent(step) {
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
				const m2 = content.match(/\/Desktop\/projects\/([a-zA-Z0-9_\-]+)/)
				if (m2) detectedProject = m2[1]
			}
		}

		if (type === 'USER_INPUT' && content) {
			const match = content.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/)
			const promptText = (match ? match[1] : content).replace(/[\r\n\t]+/g, ' ').trim()
			if (!sessionTitle) sessionTitle = promptText
			const timeStr = step.created_at ? formatDateTime(new Date(step.created_at)) : ''
			userPrompts.push({ step: step.step_index, text: promptText, time: timeStr })
		}

		if (step.tool_calls && Array.isArray(step.tool_calls)) {
			step.tool_calls.forEach(tc => {
				pendingToolCalls.push(tc)
				const args = tc.args || {}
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

				if ((tc.name === 'view_file' || tc.name === 'read_file') && (args.AbsolutePath || args.Path)) {
					const fn = basename(cleanString(args.AbsolutePath || args.Path))
					if (fn) filesViewed.set(fn, (filesViewed.get(fn) || 0) + 1)
				} else if (['replace_file_content', 'multi_replace_file_content', 'write_to_file', 'edit_file', 'write_file'].includes(tc.name) && (args.TargetFile || args.Path)) {
					const fn = basename(cleanString(args.TargetFile || args.Path))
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

