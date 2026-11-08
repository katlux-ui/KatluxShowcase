#!/usr/bin/env node
/**
 * packages/katlux-toolkit/bin/ai-tokens.mjs
 * Dynamic Week-by-Week Token Usage Analyzer, Project-by-Project Filter,
 * and Efficiency Reporter for AI coding assistant sessions (Antigravity IDE transcripts).
 *
 * Shipped with @katlux/toolkit to measure real-world AI context efficiency,
 * track week-over-week token trends, and identify token spikes per project.
 *
 * Usage:
 *   npx @katlux/toolkit tokens                       # Analyzes latest active session (#1)
 *   npx @katlux/toolkit tokens --report              # Week-by-week executive report (all projects)
 *   npx @katlux/toolkit tokens -r -P KatluxShowcase  # Week-by-week report for specific project
 *   npx @katlux/toolkit tokens --projects            # List all detected projects and session counts
 *   npx @katlux/toolkit tokens -r -w W43             # Filter report to a specific calendar week
 *   npx @katlux/toolkit tokens -r --save             # Saves week-by-week report to token-report.md
 *   npx @katlux/toolkit tokens -r --md               # Outputs pure Markdown
 *   npx @katlux/toolkit tokens -p 1                  # Paginated session browser (100 per page)
 *   npx @katlux/toolkit tokens -p 1 -P <ProjectName> # Browse sessions of a specific project
 *   npx @katlux/toolkit tokens <#|id>                # Inspect details of a specific conversation
 *   npx @katlux/toolkit tokens <#|id> -d             # Full step-by-step chronology
 */

import { existsSync, readdirSync, statSync, readFileSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { homedir } from 'node:os'

const RESET = '\x1b[0m'
const BOLD = '\x1b[1m'
const DIM = '\x1b[2m'
const CYAN = '\x1b[36m'
const GREEN = '\x1b[32m'
const YELLOW = '\x1b[33m'
const RED = '\x1b[31m'
const MAGENTA = '\x1b[35m'
const BLUE = '\x1b[34m'

const BRAIN_DIRS = [
	resolve(homedir(), '.gemini/antigravity/brain'),
	resolve(homedir(), '.gemini/antigravity-ide/brain')
]
const BRAIN_DIR = BRAIN_DIRS.find(d => existsSync(d)) || BRAIN_DIRS[0]

// Standard token estimation for code and conversation JSON (~3.75 chars per token)
export function estimateTokens(input = 0) {
	if (!input) return 0
	const chars = typeof input === 'number' ? input : (input.length || 0)
	return Math.ceil(chars / 3.75)
}

export function formatTokens(count) {
	if (count >= 1_000_000) return (count / 1_000_000).toFixed(2) + 'M'
	if (count >= 1_000) return (count / 1_000).toFixed(1) + 'k'
	return (count || 0).toLocaleString()
}

export function formatBytes(bytes) {
	if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
	if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB'
	return (bytes || 0) + ' B'
}

export function formatDateTime(d) {
	if (!d) return '-'
	const dateStr = d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
	const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
	return `${dateStr} ${timeStr}`
}

function cleanString(val) {
	if (!val) return ''
	return String(val).replace(/^["']|["']$/g, '').trim()
}

function makeBar(percent, maxLen = 16) {
	const filled = Math.min(maxLen, Math.round((percent / 100) * maxLen))
	return '█'.repeat(filled) + '░'.repeat(maxLen - filled)
}

// Calculate standard ISO Week (e.g. "2026-W43")
export function getWeekKey(date) {
	const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
	const dayNum = d.getUTCDay() || 7
	d.setUTCDate(d.getUTCDate() + 4 - dayNum)
	const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
	const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7)
	return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

export function getWeekDateRange(weekKey) {
	const match = weekKey.match(/^(\d{4})-W(\d{2})$/)
	if (!match) return weekKey
	const year = parseInt(match[1], 10)
	const week = parseInt(match[2], 10)

	// Jan 4th is always in week 1
	const jan4 = new Date(Date.UTC(year, 0, 4))
	const jan4Day = jan4.getUTCDay() || 7
	const mondayWeek1 = new Date(jan4.getTime() - (jan4Day - 1) * 86400000)
	const monday = new Date(mondayWeek1.getTime() + (week - 1) * 7 * 86400000)
	const sunday = new Date(monday.getTime() + 6 * 86400000)

	const monStr = monday.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
	const sunStr = sunday.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
	return `${monStr} – ${sunStr}`
}

// Fast 16KB header inspection to avoid loading full multimegabyte JSONL files into memory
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

		// Detect project name dynamically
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

		// Detect initial prompt title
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

		// Approximate step count based on average JSONL line size (~1.5KB)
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
	const mcpCalls = {
		inspectProject: 0,
		validateCode: 0,
		otherMcp: 0,
		total: 0
	}
	let sessionTitle = ''
	let detectedProject = previewProject

	const pendingToolCalls = []

	steps.forEach(step => {
		const type = step.type || 'OTHER'
		let content = ''
		if (type === 'PLANNER_RESPONSE') {
			const parts = []
			if (typeof step.content === 'string' && step.content) {
				parts.push(step.content)
			} else if (step.content && typeof step.content !== 'string') {
				parts.push(JSON.stringify(step.content))
			}
			if (step.thinking && typeof step.thinking === 'string') {
				parts.push(step.thinking)
			}
			if (step.tool_calls) {
				parts.push(JSON.stringify(step.tool_calls))
			}
			content = parts.join('\n')
		} else {
			if (typeof step.content === 'string') {
				content = step.content
			} else if (step.tool_calls) {
				content = JSON.stringify(step.tool_calls)
			} else if (step.content) {
				content = JSON.stringify(step.content)
			}
		}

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

		// Track tool call targets
		if (step.tool_calls && Array.isArray(step.tool_calls)) {
			step.tool_calls.forEach(tc => {
				pendingToolCalls.push(tc)
				const args = tc.args || {}
				let toolName = tc.name
				if (tc.name === 'call_mcp_tool') {
					toolName = cleanString(args.ToolName)
				}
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
				} else if ((tc.name === 'replace_file_content' || tc.name === 'multi_replace_file_content' || tc.name === 'write_to_file' || tc.name === 'edit_file' || tc.name === 'write_file') && (args.TargetFile || args.Path)) {
					const fn = basename(cleanString(args.TargetFile || args.Path))
					if (fn) filesModified.set(fn, (filesModified.get(fn) || 0) + 1)
				}
			})
		}

		const chars = content.length
		const tokens = estimateTokens(chars)

		totalChars += chars

		if (type === 'PLANNER_RESPONSE') {
			outputChars += chars
		} else {
			inputChars += chars
		}

		let catType = type
		if (type === 'READ_FILE') catType = 'VIEW_FILE'
		if (type === 'MCP_TOOL' || type === 'CALL_MCP_TOOL') catType = 'MCP_TOOL'

		if (type === 'GENERIC') {
			const correspondingTool = pendingToolCalls.shift()
			if (correspondingTool) {
				const toolName = correspondingTool.name || ''
				if (toolName === 'read_file' || toolName === 'view_file') {
					catType = 'VIEW_FILE'
				} else if (toolName === 'run_command' || toolName === 'manage_task') {
					catType = 'RUN_COMMAND'
				} else if (
					toolName === 'edit_file' ||
					toolName === 'write_file' ||
					toolName === 'replace_file_content' ||
					toolName === 'multi_replace_file_content' ||
					toolName === 'write_to_file'
				) {
					catType = 'CODE_ACTION'
				} else if (
					toolName === 'call_mcp_tool' ||
					toolName.startsWith('mcp_') ||
					toolName.startsWith('katlux_')
				) {
					catType = 'MCP_TOOL'
				} else if (toolName === 'grep_search') {
					catType = 'GREP_SEARCH'
				} else if (toolName === 'list_dir' || toolName === 'find_by_name') {
					catType = 'LIST_DIRECTORY'
				} else {
					catType = 'OTHER'
				}
			} else {
				catType = 'OTHER'
			}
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

	const totalTokens = estimateTokens(totalChars)
	const inputTokens = estimateTokens(inputChars)
	const outputTokens = estimateTokens(outputChars)

	spikes.sort((a, b) => b.tokens - a.tokens)

	const topViewedFiles = [...filesViewed.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
	const topModifiedFiles = [...filesModified.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)

	return {
		conversationId,
		project: detectedProject,
		sessionTitle: sessionTitle || '(no title)',
		mtime,
		weekKey: getWeekKey(mtime),
		totalSteps: steps.length,
		totalChars,
		totalTokens,
		inputTokens,
		outputTokens,
		categories,
		mcpCalls,
		spikes: spikes.slice(0, 5),
		userPrompts,
		topViewedFiles,
		topModifiedFiles,
		allFilesViewed: filesViewed,
		allFilesModified: filesModified
	}
}

// ── Project List View ───────────────────────────────────────────────────────
export function listDetectedProjects(conversations) {
	console.log(`\n${BOLD}╭──────────────────────────────────────────────────────────────────────────────╮${RESET}`)
	console.log(`${BOLD}│                      DETECTED ANTIGRAVITY PROJECTS                           │${RESET}`)
	console.log(`${BOLD}╰──────────────────────────────────────────────────────────────────────────────╯${RESET}`)

	const projectMap = new Map()

	conversations.forEach(c => {
		const prj = c.preview.project
		if (prj === 'Unknown' || c.preview.rawSize === 0) return
		if (!projectMap.has(prj)) {
			projectMap.set(prj, { name: prj, count: 0, tokens: 0, latest: c.mtime })
		}
		const p = projectMap.get(prj)
		p.count++
		p.tokens += c.preview.estimatedTokens
		if (c.mtime > p.latest) p.latest = c.mtime
	})

	console.log(`  ${'#'.padStart(3)} ${'PROJECT NAME'.padEnd(26)} ${'SESSIONS'.padStart(10)} ${'TOTAL TOKENS'.padStart(14)}  LAST ACTIVE`)
	console.log(`  ${'─'.repeat(3)} ${'─'.repeat(26)} ${'─'.repeat(10)} ${'─'.repeat(14)}  ${'─'.repeat(16)}`)

	let idx = 1
	for (const p of projectMap.values()) {
		const dateStr = p.latest.toLocaleDateString() + ' ' + p.latest.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
		console.log(
			`  ${CYAN}${String(idx++).padStart(3)}${RESET} ` +
			`${BOLD}${p.name.padEnd(26)}${RESET} ` +
			`${String(p.count).padStart(10)} ` +
			`${formatTokens(p.tokens).padStart(14)}  ` +
			`${DIM}${dateStr}${RESET}`
		)
	}

	console.log(`\n${BOLD}Filter Commands:${RESET}`)
	for (const p of projectMap.values()) {
		console.log(`  • View ${p.name}: ${CYAN}npx @katlux/toolkit tokens -P ${p.name} --report${RESET}`)
	}
	console.log()
}

// ── Week-by-Week Executive Token Report Generator ───────────────────────────
export function generateWeekReport({ weekFilter = '', projectFilter = '', asMarkdown = false, saveFile = false }) {
	const all = getConversations()
	if (all.length === 0) {
		console.log(`${RED}No conversations found in ${BRAIN_DIR}${RESET}`)
		return
	}

	// Attach previews quickly using fast header scan
	const mapped = all.map((c, i) => ({
		...c,
		originalIndex: i + 1,
		preview: getConversationPreviewFast(c.path)
	}))

	// Filter by project if requested
	let filtered = mapped
	if (projectFilter) {
		const q = projectFilter.toLowerCase()
		filtered = mapped.filter(c => c.preview.project.toLowerCase().includes(q))
		if (filtered.length === 0) {
			console.log(`\n${RED}No sessions found for project matching "${projectFilter}".${RESET}`)
			console.log(`Run ${CYAN}npx @katlux/toolkit tokens --projects${RESET} to view all detected projects.\n`)
			return
		}
	}

	// Filter out completely empty bootstrap directories
	const activeConversations = filtered.filter(c => c.preview.rawSize > 0)

	// Group sessions into calendar weeks
	const weeklyMap = new Map()

	activeConversations.forEach(conv => {
		const wk = conv.weekKey
		if (!weeklyMap.has(wk)) {
			weeklyMap.set(wk, {
				weekKey: wk,
				dateRange: getWeekDateRange(wk),
				dirs: []
			})
		}
		weeklyMap.get(wk).dirs.push(conv)
	})

	// Process each week's sessions
	const weeklyStats = []

	for (const [wk, entry] of weeklyMap.entries()) {
		if (weekFilter && !wk.toLowerCase().includes(weekFilter.toLowerCase())) {
			continue
		}

		const analyzedSessions = entry.dirs.map(d => {
			const steps = parseTranscript(d.path)
			return steps ? analyzeSession(steps, d.id, d.mtime, d.preview.project) : null
		}).filter(Boolean)

		if (analyzedSessions.length === 0) continue

		// Filter out trivial (< 6 steps) ping/hello sessions from task averages
		const realTasks = analyzedSessions.filter(s => s.totalSteps >= 6)
		const targetSessions = realTasks.length > 0 ? realTasks : analyzedSessions
		const trivialCount = analyzedSessions.length - targetSessions.length

		const count = targetSessions.length
		const sum = (fn) => targetSessions.reduce((s, x) => s + fn(x), 0)
		const avg = (fn) => Math.round(sum(fn) / count)

		const avgTotalTokens = avg(s => s.totalTokens)
		const avgInputTokens = avg(s => s.inputTokens)
		const avgOutputTokens = avg(s => s.outputTokens)
		const avgRunCmdTokens = avg(s => s.categories.RUN_COMMAND?.tokens || 0)
		const avgViewFileTokens = avg(s => s.categories.VIEW_FILE?.tokens || 0)
		const avgMcpTokens = avg(s => s.categories.MCP_TOOL?.tokens || 0)
		const avgMcpCalls = avg(s => s.mcpCalls?.total || 0)
		const avgSteps = avg(s => s.totalSteps)

		const claudeCost = ((avgInputTokens / 1_000_000) * 3.00 + (avgOutputTokens / 1_000_000) * 15.00).toFixed(2)
		const geminiCost = ((avgInputTokens / 1_000_000) * 0.35 + (avgOutputTokens / 1_000_000) * 1.05).toFixed(3)

		// Aggregate files and categories for this specific week
		const weekCategories = {}
		const weekViewedFiles = new Map()
		const weekModifiedFiles = new Map()

		targetSessions.forEach(s => {
			Object.entries(s.categories).forEach(([k, cat]) => {
				if (!weekCategories[k]) weekCategories[k] = { label: cat.label, count: 0, tokens: 0 }
				weekCategories[k].count += cat.count
				weekCategories[k].tokens += cat.tokens
			})
			s.allFilesViewed.forEach((c, f) => weekViewedFiles.set(f, (weekViewedFiles.get(f) || 0) + c))
			s.allFilesModified.forEach((c, f) => weekModifiedFiles.set(f, (weekModifiedFiles.get(f) || 0) + c))
		})

		weeklyStats.push({
			weekKey: wk,
			dateRange: entry.dateRange,
			sessionCount: count,
			trivialCount,
			totalTokensSum: sum(s => s.totalTokens),
			avgTotalTokens,
			avgRunCmdTokens,
			avgViewFileTokens,
			avgMcpTokens,
			avgMcpCalls,
			avgSteps,
			claudeCost,
			geminiCost,
			categories: weekCategories,
			topViewed: [...weekViewedFiles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
			topModified: [...weekModifiedFiles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
		})
	}

	// Sort newest week first
	weeklyStats.sort((a, b) => b.weekKey.localeCompare(a.weekKey))

	// Compute Week-over-Week (WoW) efficiency changes dynamically
	for (let i = 0; i < weeklyStats.length; i++) {
		const current = weeklyStats[i]
		const prior = weeklyStats[i + 1]
		if (prior && prior.avgTotalTokens > 0) {
			const diff = current.avgTotalTokens - prior.avgTotalTokens
			const pct = ((diff / prior.avgTotalTokens) * 100).toFixed(1)
			current.wowPct = pct
		} else {
			current.wowPct = null
		}
	}

	const projectLabel = projectFilter ? `Project: ${projectFilter}` : 'All Projects'

	// Markdown generation
	const md = []
	md.push(`# Antigravity AI Token Usage: Week-by-Week Report`)
	md.push(`*Scope: ${projectLabel} | Analyzed ${activeConversations.length} sessions across ${weeklyStats.length} calendar weeks*\n`)

	md.push(`## 1. Week-by-Week Token & Efficiency Progression\n`)
	md.push(`| Calendar Week | Date Range | Tasks | Avg Tokens / Task | Avg Test Tokens | Avg File View | Avg MCP Tokens | Avg Steps | Avg Cost (Claude) | WoW Trend |`)
	md.push(`| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`)

	weeklyStats.forEach((w, idx) => {
		const isCurrent = idx === 0 ? ' **(Current)**' : ''
		const wowStr = w.wowPct !== null ? `${Number(w.wowPct) <= 0 ? w.wowPct + '%' : '+' + w.wowPct + '%'}` : '—'
		md.push(`| **${w.weekKey}**${isCurrent} | ${w.dateRange} | ${w.sessionCount} | **${formatTokens(w.avgTotalTokens)}** | ${formatTokens(w.avgRunCmdTokens)} | ${formatTokens(w.avgViewFileTokens)} | ${formatTokens(w.avgMcpTokens)} | ${w.avgSteps} | $${w.claudeCost} | ${wowStr} |`)
	})
	md.push('')

	md.push(`## 2. Weekly Details & Most Frequent Files\n`)
	weeklyStats.forEach(w => {
		const trivialSuffix = w.trivialCount > 0 ? ` (+${w.trivialCount} trivial)` : ''
		md.push(`### ${w.weekKey} (${w.dateRange}) — ${w.sessionCount} Tasks${trivialSuffix} | Avg ${formatTokens(w.avgTotalTokens)} Tokens | Cost $${w.claudeCost}`)
		if (w.topViewed.length > 0) {
			md.push(`- **Most Read Files:** ${w.topViewed.map(([f, n]) => `\`${f}\` (${n}x)`).join(', ')}`)
		}
		if (w.topModified.length > 0) {
			md.push(`- **Most Edited Files:** ${w.topModified.map(([f, n]) => `\`${f}\` (${n}x)`).join(', ')}`)
		}
		const totalWeekTokens = Object.values(w.categories).reduce((s, x) => s + x.tokens, 0)
		const catPcts = Object.values(w.categories)
			.filter(c => c.tokens > 0)
			.sort((a, b) => b.tokens - a.tokens)
			.map(c => `${c.label}: ${((c.tokens / totalWeekTokens) * 100).toFixed(0)}%`)
			.slice(0, 4)
			.join(' | ')
		if (catPcts) {
			md.push(`- **Key Categories:** ${catPcts}`)
		}
		md.push('')
	})

	const mdOutput = md.join('\n')

	if (saveFile) {
		const outPath = resolve(process.cwd(), 'token-report.md')
		writeFileSync(outPath, mdOutput, 'utf-8')
		console.log(`${GREEN}✓ Week-by-week report saved to ${outPath}${RESET}\n`)
	}

	if (asMarkdown) {
		console.log(mdOutput)
		return
	}

	// Terminal Visual Output
	console.log(`\n${BOLD}╭──────────────────────────────────────────────────────────────────────────────╮${RESET}`)
	console.log(`${BOLD}│             ANTIGRAVITY AI TOKEN USAGE: WEEK-BY-WEEK REPORT                  │${RESET}`)
	console.log(`${BOLD}╰──────────────────────────────────────────────────────────────────────────────╯${RESET}`)
	console.log(`  Scope: ${BOLD}${projectLabel}${RESET} (${activeConversations.length} total sessions analyzed across ${weeklyStats.length} calendar weeks)\n`)

	console.log(`${BOLD}1. WEEK-BY-WEEK PROGRESSION TABLE${RESET}`)
	console.log(`  ${'WEEK'.padEnd(10)} ${'DATE RANGE'.padEnd(16)} ${'TASKS'.padStart(6)} ${'AVG TOKENS'.padStart(11)} ${'TESTS'.padStart(8)} ${'VIEW'.padStart(8)} ${'MCP'.padStart(8)} ${'STEPS'.padStart(6)} ${'COST'.padStart(7)}  ${'WoW TREND'.padStart(10)}`)
	console.log(`  ${'─'.repeat(10)} ${'─'.repeat(16)} ${'─'.repeat(6)} ${'─'.repeat(11)} ${'─'.repeat(8)} ${'─'.repeat(8)} ${'─'.repeat(8)} ${'─'.repeat(6)} ${'─'.repeat(7)}  ${'─'.repeat(10)}`)

	weeklyStats.forEach((w, idx) => {
		const isCurrent = idx === 0
		const weekLabel = (w.weekKey.replace('2026-', '') + (isCurrent ? '*' : '')).padEnd(10)
		const wowColor = w.wowPct && Number(w.wowPct) <= 0 ? GREEN : (w.wowPct ? RED : DIM)
		const wowStr = w.wowPct !== null ? (Number(w.wowPct) <= 0 ? w.wowPct + '%' : '+' + w.wowPct + '%') : '—'

		console.log(
			`  ${isCurrent ? GREEN : CYAN}${weekLabel}${RESET} ` +
			`${w.dateRange.padEnd(16)} ` +
			`${String(w.sessionCount).padStart(6)} ` +
			`${BOLD}${formatTokens(w.avgTotalTokens).padStart(11)}${RESET} ` +
			`${formatTokens(w.avgRunCmdTokens).padStart(8)} ` +
			`${formatTokens(w.avgViewFileTokens).padStart(8)} ` +
			`${formatTokens(w.avgMcpTokens).padStart(8)} ` +
			`${String(w.avgSteps).padStart(6)} ` +
			`${('$' + w.claudeCost).padStart(7)}  ` +
			`${wowColor}${wowStr.padStart(10)}${RESET}`
		)
	})

	console.log(`  ${DIM}* Current calendar week. Costs estimated using Claude 3.5 Sonnet.${RESET}\n`)

	console.log(`${BOLD}2. WEEKLY DETAILS & MOST FREQUENT FILES${RESET}`)
	weeklyStats.forEach(w => {
		const totalWeekTokens = Object.values(w.categories).reduce((s, x) => s + x.tokens, 0)
		const trivialSuffix = w.trivialCount > 0 ? ` (+${w.trivialCount} trivial)` : ''
		console.log(`  ${CYAN}${BOLD}[Week ${w.weekKey}: ${w.dateRange}]${RESET} — ${w.sessionCount} Tasks${trivialSuffix} | Avg ${formatTokens(w.avgTotalTokens)} Tokens | Avg Steps: ${w.avgSteps}`)
		if (w.topViewed.length > 0) {
			console.log(`    ${CYAN}Most Read:${RESET}   ${w.topViewed.map(([f, n]) => `${f} (${n}x)`).join(', ')}`)
		}
		if (w.topModified.length > 0) {
			console.log(`    ${YELLOW}Most Edited:${RESET} ${w.topModified.map(([f, n]) => `${f} (${n}x)`).join(', ')}`)
		}

		// Top categories
		const topCats = Object.values(w.categories)
			.filter(c => c.tokens > 0)
			.sort((a, b) => b.tokens - a.tokens)
			.slice(0, 4)
			.map(c => `${c.label}: ${((c.tokens / totalWeekTokens) * 100).toFixed(0)}%`)
			.join(' | ')
		if (topCats) {
			console.log(`    ${DIM}Categories:${RESET}  ${DIM}${topCats}${RESET}`)
		}
		console.log()
	})

	console.log(`${DIM}Commands:${RESET}`)
	console.log(`  • Filter project:    ${CYAN}npx @katlux/toolkit tokens -P <projectName> --report${RESET}`)
	console.log(`  • List projects:     ${CYAN}npx @katlux/toolkit tokens --projects${RESET}`)
	console.log(`  • Save as Markdown:  ${CYAN}npx @katlux/toolkit tokens --report --save${RESET}`)
	console.log(`  • Filter single week:${CYAN}npx @katlux/toolkit tokens -w W43${RESET}`)
	console.log(`  • Browse sessions:   ${CYAN}npx @katlux/toolkit tokens -p 1${RESET}\n`)
}

// ── CLI Argument Parsing & Routing ──────────────────────────────────────────
const args = process.argv.slice(2)
const showDetail = args.includes('-d') || args.includes('--detail')

// Project filter flag
let projectFilter = ''
const prjArgIdx = args.findIndex(a => a === '-P' || a === '--project')
if (prjArgIdx !== -1 && args[prjArgIdx + 1] && !args[prjArgIdx + 1].startsWith('-')) {
	projectFilter = args[prjArgIdx + 1]
	if (projectFilter === 'current' || projectFilter === '.') {
		projectFilter = basename(process.cwd())
	}
}

// List projects mode
if (args.includes('--projects') || args.includes('-P') && !projectFilter) {
	const all = getConversations().map(c => ({
		...c,
		preview: getConversationPreviewFast(c.path)
	}))
	listDetectedProjects(all)
	process.exit(0)
}

// Report mode (default if called with --report, -r, or if --week is provided)
const isReport = args.includes('--report') || args.includes('-r') || args.includes('--weekly')
const asMarkdown = args.includes('--md') || args.includes('--markdown')
const saveFile = args.includes('--save')

// Week filter
let weekFilter = ''
const weekArgIdx = args.findIndex(a => a === '-w' || a === '--week')
if (weekArgIdx !== -1 && args[weekArgIdx + 1]) {
	weekFilter = args[weekArgIdx + 1]
}

if (isReport || weekFilter) {
	generateWeekReport({ weekFilter, projectFilter, asMarkdown, saveFile })
	process.exit(0)
}

// Search term
let searchQuery = ''
const searchArgIdx = args.findIndex(a => a === '-s' || a === '--search' || a === '-q')
if (searchArgIdx !== -1 && args[searchArgIdx + 1]) {
	searchQuery = args[searchArgIdx + 1].toLowerCase()
}

// Extract page
let page = 1
const pageArgIdx = args.findIndex(a => a === '-p' || a === '--page')
if (pageArgIdx !== -1 && args[pageArgIdx + 1]) {
	page = Math.max(1, parseInt(args[pageArgIdx + 1], 10) || 1)
}

// Extract limit (default 100 per page)
let limit = 100
const limitArgIdx = args.findIndex(a => a === '-l' || a === '--limit')
if (limitArgIdx !== -1 && args[limitArgIdx + 1]) {
	limit = Math.max(1, parseInt(args[limitArgIdx + 1], 10) || 100)
}

const allConversations = getConversations()

if (allConversations.length === 0) {
	console.log(`${RED}No conversations found in ${BRAIN_DIR}${RESET}`)
	process.exit(1)
}

// Map previews quickly using fast header inspection
const mappedConversations = allConversations.map((c, i) => {
	const preview = getConversationPreviewFast(c.path, searchQuery)
	return {
		...c,
		originalIndex: i + 1,
		preview
	}
})

// Filter by project if specified
let projectFilteredConversations = mappedConversations
if (projectFilter) {
	const q = projectFilter.toLowerCase()
	projectFilteredConversations = mappedConversations.filter(c => c.preview.project.toLowerCase().includes(q))
}

// Filter if search query provided
let filteredConversations = projectFilteredConversations
if (searchQuery) {
	filteredConversations = projectFilteredConversations.filter(c =>
		c.id.toLowerCase().includes(searchQuery) ||
		(c.preview.fullTitle && c.preview.fullTitle.toLowerCase().includes(searchQuery)) ||
		c.preview.matchesSearch
	)
}

// Positional argument
const positionalArgs = args.filter(a =>
	!a.startsWith('-') &&
	a !== String(page) &&
	a !== String(limit) &&
	a !== searchQuery &&
	a !== weekFilter &&
	a !== projectFilter
)
const targetArg = positionalArgs[0]
const targetIndex = targetArg && /^\d+$/.test(targetArg) ? parseInt(targetArg, 10) : null

const isExplicitList = args.includes('--list') || pageArgIdx !== -1 || searchArgIdx !== -1 || projectFilter !== ''

// ── 1. Page-by-Page Conversation List View ──────────────────────────────────
if ((isExplicitList && !targetIndex) || (searchQuery && !targetIndex)) {
	const total = filteredConversations.length
	const totalPages = Math.max(1, Math.ceil(total / limit))
	page = Math.min(page, totalPages)

	const startIndex = (page - 1) * limit
	const pageItems = filteredConversations.slice(startIndex, startIndex + limit)

	console.log(`\n${BOLD}╭──────────────────────────────────────────────────────────────────────────────╮${RESET}`)
	console.log(`${BOLD}│                   ANTIGRAVITY CONVERSATIONS BROWSER                          │${RESET}`)
	console.log(`${BOLD}╰──────────────────────────────────────────────────────────────────────────────╯${RESET}`)
	if (projectFilter) {
		console.log(`  Project Filter: ${GREEN}${projectFilter}${RESET}`)
	}
	if (searchQuery) {
		console.log(`  Filtered by: ${YELLOW}"${searchQuery}"${RESET} (${total} matching)`)
	}
	console.log(`  Showing Page ${BOLD}${page}${RESET} of ${BOLD}${totalPages}${RESET} (${total === 0 ? 0 : startIndex + 1}–${Math.min(startIndex + limit, total)} of ${total} conversations)\n`)

	if (total === 0) {
		console.log(`  ${RED}No conversations found matching criteria.${RESET}\n`)
		process.exit(0)
	}

	console.log(`  ${'#'.padStart(4)} ${'ID'.padEnd(9)} ${'PROJECT'.padEnd(16)} ${'WEEK'.padEnd(6)} ${'TOPIC / PROMPT'.padEnd(34)} ${'TOKENS'.padStart(8)}  ${'LAST ACTIVE'.padEnd(19)}  STARTED`)
	console.log(`  ${'─'.repeat(4)} ${'─'.repeat(9)} ${'─'.repeat(16)} ${'─'.repeat(6)} ${'─'.repeat(34)} ${'─'.repeat(8)}  ${'─'.repeat(19)}  ${'─'.repeat(19)}`)

	pageItems.forEach(conv => {
		const preview = conv.preview
		const shortId = conv.id.slice(0, 8)
		const lastActiveStr = formatDateTime(conv.lastActive)
		const createdStr = formatDateTime(conv.createdAt)
		const shortWeek = conv.weekKey.replace('2026-', '')
		const prjStr = (preview.project || 'Unknown').slice(0, 15)

		const indexColor = conv.originalIndex === 1 ? GREEN : CYAN
		console.log(
			`  ${indexColor}${String(conv.originalIndex).padStart(4)}${RESET} ` +
			`${shortId.padEnd(9)} ` +
			`${YELLOW}${prjStr.padEnd(16)}${RESET} ` +
			`${DIM}${shortWeek.padEnd(6)}${RESET} ` +
			`${preview.title.padEnd(34)} ` +
			`${BOLD}${formatTokens(preview.estimatedTokens).padStart(8)}${RESET}  ` +
			`${GREEN}${lastActiveStr.padEnd(19)}${RESET}  ` +
			`${DIM}${createdStr}${RESET}`
		)
	})

	console.log(`\n${BOLD}Navigation & Actions:${RESET}`)
	if (page < totalPages) {
		console.log(`  • Next page:     ${CYAN}npx @katlux/toolkit tokens -p ${page + 1}${projectFilter ? ` -P ${projectFilter}` : ''}${RESET}`)
	}
	if (page > 1) {
		console.log(`  • Previous page: ${CYAN}npx @katlux/toolkit tokens -p ${page - 1}${projectFilter ? ` -P ${projectFilter}` : ''}${RESET}`)
	}
	console.log(`  • Filter project:${CYAN}npx @katlux/toolkit tokens -P <projectName>${RESET}`)
	console.log(`  • Weekly report: ${CYAN}npx @katlux/toolkit tokens --report${projectFilter ? ` -P ${projectFilter}` : ''}${RESET}`)
	console.log(`  • Inspect one:   ${CYAN}npx @katlux/toolkit tokens <#>${RESET} (e.g. ${CYAN}tokens ${pageItems[0]?.originalIndex}${RESET} or ${CYAN}tokens ${pageItems[0]?.id.slice(0, 8)}${RESET})`)
	console.log(`  • Detailed steps:${CYAN} npx @katlux/toolkit tokens <#> -d${RESET}\n`)
	process.exit(0)
}

// ── 2. Single Conversation Detail View ──────────────────────────────────────
let selectedConv = allConversations[0]

if (targetIndex !== null) {
	if (targetIndex < 1 || targetIndex > allConversations.length) {
		console.log(`${RED}Invalid index #${targetIndex}. Available: 1 to ${allConversations.length}.${RESET}`)
		process.exit(1)
	}
	selectedConv = allConversations[targetIndex - 1]
} else if (targetArg) {
	const found = allConversations.find(c => c.id.toLowerCase().startsWith(targetArg.toLowerCase()))
	if (!found) {
		console.log(`${RED}Conversation matching "${targetArg}" not found.${RESET}`)
		console.log(`Run ${CYAN}npx @katlux/toolkit tokens -p 1${RESET} to view all conversations.`)
		process.exit(1)
	}
	selectedConv = found
}

const steps = parseTranscript(selectedConv.path)
if (!steps) {
	console.log(`${RED}No transcript found for conversation ${selectedConv.id}${RESET}`)
	process.exit(1)
}

const previewMeta = getConversationPreviewFast(selectedConv.path)
const data = analyzeSession(steps, selectedConv.id, selectedConv.mtime, previewMeta.project)
const convIndex = allConversations.findIndex(c => c.id === selectedConv.id) + 1

// Print Dashboard
console.log(`\n${BOLD}╭──────────────────────────────────────────────────────────────────────────╮${RESET}`)
console.log(`${BOLD}│                       AI CONVERSATION TOKEN LOG                          │${RESET}`)
console.log(`${BOLD}╰──────────────────────────────────────────────────────────────────────────╯${RESET}`)
console.log(`  ${BOLD}Conversation Index:${RESET} ${GREEN}#${convIndex}${RESET} of ${allConversations.length}`)
console.log(`  ${BOLD}Project:${RESET}            ${YELLOW}${data.project}${RESET} (${CYAN}${data.weekKey}${RESET})`)
console.log(`  ${BOLD}Conversation ID:${RESET}    ${CYAN}${data.conversationId}${RESET}`)
console.log(`  ${BOLD}Topic / Prompt:${RESET}     ${YELLOW}"${data.sessionTitle}"${RESET}`)
console.log(`  ${BOLD}Started:${RESET}            ${formatDateTime(selectedConv.createdAt)}`)
console.log(`  ${BOLD}Last Active:${RESET}        ${GREEN}${formatDateTime(selectedConv.lastActive)}${RESET}`)
console.log(`  ${BOLD}Total Steps:${RESET}        ${data.totalSteps} recorded steps`)
console.log(`  ${BOLD}Transcript Size:${RESET}    ${formatBytes(data.totalChars)} total characters\n`)

console.log(`${BOLD}Token Summary (Estimated BPE):${RESET}`)
console.log(`  ${GREEN}● Total Tokens:${RESET}      ${BOLD}${formatTokens(data.totalTokens)}${RESET} tokens (~${data.totalTokens.toLocaleString()})`)
console.log(`  ${BLUE}↳ Input Tokens:${RESET}      ${formatTokens(data.inputTokens)} tokens (${Math.round((data.inputTokens / data.totalTokens) * 100 || 0)}%)`)
console.log(`  ${MAGENTA}↳ Output Tokens:${RESET}     ${formatTokens(data.outputTokens)} tokens (${Math.round((data.outputTokens / data.totalTokens) * 100 || 0)}%)\n`)

console.log(`${BOLD}Approximate Model Cost (if fresh API query):${RESET}`)
const geminiCost = ((data.inputTokens / 1_000_000) * 0.35 + (data.outputTokens / 1_000_000) * 1.05).toFixed(4)
const claudeCost = ((data.inputTokens / 1_000_000) * 3.00 + (data.outputTokens / 1_000_000) * 15.00).toFixed(4)
const gptCost = ((data.inputTokens / 1_000_000) * 2.50 + (data.outputTokens / 1_000_000) * 10.00).toFixed(4)
console.log(`  Gemini 1.5/2.0 Flash : ${GREEN}$${geminiCost}${RESET}`)
console.log(`  Claude 3.5 Sonnet    : ${YELLOW}$${claudeCost}${RESET}`)
console.log(`  GPT-4o               : ${CYAN}$${gptCost}${RESET}\n`)

// User turns / questions in this conversation
if (data.userPrompts.length > 0) {
	console.log(`${BOLD}Conversation Turns (${data.userPrompts.length} User Requests):${RESET}`)
	if (data.userPrompts.length <= 8) {
		data.userPrompts.forEach((p, idx) => {
			const timeLabel = p.time ? `${DIM}(${p.time})${RESET} ` : ''
			console.log(`  ${CYAN}Turn ${idx + 1}${RESET} [Step #${p.step}] ${timeLabel}${p.text.slice(0, 85)}${p.text.length > 85 ? '...' : ''}`)
		})
	} else {
		data.userPrompts.slice(0, 2).forEach((p, idx) => {
			const timeLabel = p.time ? `${DIM}(${p.time})${RESET} ` : ''
			console.log(`  ${CYAN}Turn ${idx + 1}${RESET} [Step #${p.step}] ${timeLabel}${p.text.slice(0, 85)}${p.text.length > 85 ? '...' : ''}`)
		})
		console.log(`  ${DIM}... and ${data.userPrompts.length - 8} earlier turns ...${RESET}`)
		const lastTurns = data.userPrompts.slice(-6)
		const startIdx = data.userPrompts.length - 6
		lastTurns.forEach((p, i) => {
			const idx = startIdx + i
			const timeLabel = p.time ? `${GREEN}(${p.time})${RESET} ` : ''
			console.log(`  ${CYAN}Turn ${idx + 1}${RESET} [Step #${p.step}] ${timeLabel}${p.text.slice(0, 85)}${p.text.length > 85 ? '...' : ''}`)
		})
	}
	console.log(`  ${DIM}Tip: Run with -d to see full chronology of every turn and tool call.${RESET}\n`)
}

console.log(`${BOLD}Token Breakdown by Event Category:${RESET}`)
console.log(`  ${'CATEGORY'.padEnd(25)} ${'CALLS'.padStart(6)} ${'TOKENS'.padStart(10)} ${'PERCENT'.padStart(8)}`)
console.log(`  ${'─'.repeat(25)} ${'─'.repeat(6)} ${'─'.repeat(10)} ${'─'.repeat(8)}`)

Object.entries(data.categories)
	.filter(([_, cat]) => cat.count > 0)
	.sort((a, b) => b[1].tokens - a[1].tokens)
	.forEach(([type, cat]) => {
		const pct = Math.round((cat.tokens / data.totalTokens) * 100) || 0
		const color = pct > 40 ? RED : pct > 20 ? YELLOW : CYAN
		console.log(
			`  ${cat.label.padEnd(25)} ` +
			`${String(cat.count).padStart(6)} ` +
			`${BOLD}${formatTokens(cat.tokens).padStart(10)}${RESET} ` +
			`${color}${String(pct + '%').padStart(8)}${RESET}`
		)
	})

// Top Files Accessed
if (data.topViewedFiles.length > 0 || data.topModifiedFiles.length > 0) {
	console.log(`\n${BOLD}Key Files Touched in this Session:${RESET}`)
	if (data.topModifiedFiles.length > 0) {
		console.log(`  ${YELLOW}Modified:${RESET} ${data.topModifiedFiles.map(([f, n]) => `${f} (${n}x)`).join(', ')}`)
	}
	if (data.topViewedFiles.length > 0) {
		console.log(`  ${CYAN}Viewed:${RESET}   ${data.topViewedFiles.map(([f, n]) => `${f} (${n}x)`).join(', ')}`)
	}
}

if (data.mcpCalls && data.mcpCalls.total > 0) {
	console.log(`\n${BOLD}MCP Introspection Invocations:${RESET}`)
	console.log(`  katlux_inspect_project : ${data.mcpCalls.inspectProject} call(s)`)
	console.log(`  katlux_validate_code    : ${data.mcpCalls.validateCode} call(s)`)
	if (data.mcpCalls.otherMcp > 0) {
		console.log(`  other MCP tools        : ${data.mcpCalls.otherMcp} call(s)`)
	}
}

console.log(`\n${BOLD}Top 5 Largest Token Spikes in this Session:${RESET}`)
data.spikes.forEach((spike, idx) => {
	console.log(`  ${idx + 1}. [Step #${spike.step_index}] ${YELLOW}${formatTokens(spike.tokens)} tokens${RESET} (${spike.type})`)
	console.log(`     ${DIM}"${spike.preview}..."${RESET}`)
})

if (showDetail) {
	console.log(`\n${BOLD}Full Step Chronology:${RESET}`)
	steps.forEach(s => {
		let c = ''
		if (typeof s.content === 'string') c = s.content
		else if (s.tool_calls) c = JSON.stringify(s.tool_calls)
		else if (s.content) c = JSON.stringify(s.content)
		const tok = estimateTokens(c)
		const preview = c.replace(/[\r\n\t]+/g, ' ').slice(0, 60).trim()
		console.log(`  [#${String(s.step_index).padStart(3)}] ${s.type.padEnd(20)} ${formatTokens(tok).padStart(8)} tokens ${DIM}${preview}${RESET}`)
	})
} else {
	console.log(`\n${DIM}Commands:${RESET}`)
	console.log(`  • Weekly Report:    ${CYAN}npx @katlux/toolkit tokens --report${RESET}`)
	console.log(`  • Browse list:      ${CYAN}npx @katlux/toolkit tokens -p 1${RESET}`)
	console.log(`  • Search topic:     ${CYAN}npx @katlux/toolkit tokens -s "<keyword>"${RESET}`)
	console.log(`  • View step log:    ${CYAN}npx @katlux/toolkit tokens ${convIndex} -d${RESET}\n`)
}
