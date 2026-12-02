import { basename } from 'node:path'
import {
	ANSI,
	formatBytes,
	formatDateTime,
	formatTokens,
	padTopicEnd,
	TOPIC_COLUMN_WIDTH
} from './formatAndDates.mjs'
import { getIdeAdapter, SUPPORTED_IDES } from './adapters/index.mjs'
import { generateWeekReport, listDetectedProjects } from './reportGenerator.mjs'
import { estimateTokens } from './formatAndDates.mjs'
import { resolveStepContent } from './transcriptParser.mjs'

const { RESET, BOLD, DIM, CYAN, GREEN, YELLOW, RED, MAGENTA, BLUE } = ANSI

/** Renders the paginated conversation browser list view. */
export function renderConversationListView({ filteredConversations, projectFilter, searchQuery, page, limit }) {
	const total = filteredConversations.length
	const totalPages = Math.max(1, Math.ceil(total / limit))
	const safePage = Math.min(page, totalPages)
	const startIndex = (safePage - 1) * limit
	const pageItems = filteredConversations.slice(startIndex, startIndex + limit)

	console.log(`\n${BOLD}╭──────────────────────────────────────────────────────────────────────────────╮${RESET}`)
	console.log(`${BOLD}│                   ANTIGRAVITY CONVERSATIONS BROWSER                          │${RESET}`)
	console.log(`${BOLD}╰──────────────────────────────────────────────────────────────────────────────╯${RESET}`)
	if (projectFilter) console.log(`  Project Filter: ${GREEN}${projectFilter}${RESET}`)
	if (searchQuery) console.log(`  Filtered by: ${YELLOW}"${searchQuery}"${RESET} (${total} matching)`)
	console.log(`  Showing Page ${BOLD}${safePage}${RESET} of ${BOLD}${totalPages}${RESET} (${total === 0 ? 0 : startIndex + 1}–${Math.min(startIndex + limit, total)} of ${total} conversations)\n`)

	if (total === 0) {
		console.log(`  ${RED}No conversations found matching criteria.${RESET}\n`)
		return
	}

	console.log(`  ${'#'.padStart(4)} ${'ID'.padEnd(9)} ${'PROJECT'.padEnd(16)} ${'WEEK'.padEnd(6)} ${'TOPIC / PROMPT'.padEnd(TOPIC_COLUMN_WIDTH)} ${'TOKENS'.padStart(8)}  ${'LAST ACTIVE'.padEnd(19)}  STARTED`)
	console.log(`  ${'─'.repeat(4)} ${'─'.repeat(9)} ${'─'.repeat(16)} ${'─'.repeat(6)} ${'─'.repeat(TOPIC_COLUMN_WIDTH)} ${'─'.repeat(8)}  ${'─'.repeat(19)}  ${'─'.repeat(19)}`)

	pageItems.forEach(conv => {
		const preview = conv.preview
		const indexColor = conv.originalIndex === 1 ? GREEN : CYAN
		console.log(
			`  ${indexColor}${String(conv.originalIndex).padStart(4)}${RESET} ` +
			`${conv.id.slice(0, 8).padEnd(9)} ` +
			`${YELLOW}${(preview.project || 'Unknown').slice(0, 15).padEnd(16)}${RESET} ` +
			`${DIM}${conv.weekKey.replace('2026-', '').padEnd(6)}${RESET} ` +
			`${padTopicEnd(preview.title || '', TOPIC_COLUMN_WIDTH)} ` +
			`${BOLD}${formatTokens(preview.estimatedTokens).padStart(8)}${RESET}  ` +
			`${GREEN}${formatDateTime(conv.lastActive).padEnd(19)}${RESET}  ` +
			`${DIM}${formatDateTime(conv.createdAt)}${RESET}`
		)
	})

	console.log(`\n${BOLD}Navigation & Actions:${RESET}`)
	if (safePage < totalPages) console.log(`  • Next page:      ${CYAN}npm run ai:tokens -- -p ${safePage + 1}${projectFilter ? ` -P ${projectFilter}` : ''}${RESET}`)
	if (safePage > 1) console.log(`  • Previous page:  ${CYAN}npm run ai:tokens -- -p ${safePage - 1}${projectFilter ? ` -P ${projectFilter}` : ''}${RESET}`)
	console.log(`  • Filter project: ${CYAN}npm run ai:tokens -- -P <projectName>${RESET}`)
	console.log(`  • Weekly report:  ${CYAN}${projectFilter ? `npm run ai:tokens -- --report -P ${projectFilter}` : 'npm run ai:tokens:report'}${RESET}`)
	console.log(`  • Inspect one:    ${CYAN}npm run ai:tokens -- <#>${RESET} (e.g. ${CYAN}npm run ai:tokens -- ${pageItems[0]?.originalIndex}${RESET} or ${CYAN}npm run ai:tokens -- ${pageItems[0]?.id.slice(0, 8)}${RESET})`)
	console.log(`  • Detailed steps: ${CYAN}npm run ai:tokens -- <#> -d${RESET}\n`)
}

/** Renders the detailed token breakdown and optional chronology for a single session. */
export function renderSingleConversationDetailView(selectedConv, allConversations, showDetail, adapter = getIdeAdapter('antigravity')) {
	const steps = adapter.parseTranscript(selectedConv.path)
	if (!steps) {
		console.log(`${RED}No transcript found for conversation ${selectedConv.id}${RESET}`)
		process.exit(1)
	}

	const previewMeta = adapter.getConversationPreviewFast(selectedConv.path)
	const data = adapter.analyzeSession(steps, selectedConv.id, selectedConv.mtime, previewMeta.project)
	const convIndex = allConversations.findIndex(c => c.id === selectedConv.id) + 1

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

	if (data.userPrompts.length > 0) {
		console.log(`${BOLD}Conversation Turns (${data.userPrompts.length} User Requests):${RESET}`)
		const formatTurn = (p, idx, timeColor = DIM) => {
			const timeLabel = p.time ? `${timeColor}(${p.time})${RESET} ` : ''
			console.log(`  ${CYAN}Turn ${idx + 1}${RESET} [Step #${p.step}] ${timeLabel}${p.text.slice(0, 85)}${p.text.length > 85 ? '...' : ''}`)
		}
		if (data.userPrompts.length <= 8) {
			data.userPrompts.forEach((p, idx) => formatTurn(p, idx))
		} else {
			data.userPrompts.slice(0, 2).forEach((p, idx) => formatTurn(p, idx))
			console.log(`  ${DIM}... and ${data.userPrompts.length - 8} earlier turns ...${RESET}`)
			const startIdx = data.userPrompts.length - 6
			data.userPrompts.slice(-6).forEach((p, i) => formatTurn(p, startIdx + i, GREEN))
		}
		console.log(`  ${DIM}Tip: Run with -d to see full chronology of every turn and tool call.${RESET}\n`)
	}

	console.log(`${BOLD}Token Breakdown by Event Category:${RESET}`)
	console.log(`  ${'CATEGORY'.padEnd(25)} ${'CALLS'.padStart(6)} ${'TOKENS'.padStart(10)} ${'PERCENT'.padStart(8)}`)
	console.log(`  ${'─'.repeat(25)} ${'─'.repeat(6)} ${'─'.repeat(10)} ${'─'.repeat(8)}`)
	Object.entries(data.categories)
		.filter(([_, cat]) => cat.count > 0)
		.sort((a, b) => b[1].tokens - a[1].tokens)
		.forEach(([_, cat]) => {
			const pct = Math.round((cat.tokens / data.totalTokens) * 100) || 0
			const color = pct > 40 ? RED : pct > 20 ? YELLOW : CYAN
			console.log(`  ${cat.label.padEnd(25)} ${String(cat.count).padStart(6)} ${BOLD}${formatTokens(cat.tokens).padStart(10)}${RESET} ${color}${String(pct + '%').padStart(8)}${RESET}`)
		})

	if (data.topViewedFiles.length > 0 || data.topModifiedFiles.length > 0) {
		console.log(`\n${BOLD}Key Files Touched in this Session:${RESET}`)
		if (data.topModifiedFiles.length > 0) console.log(`  ${YELLOW}Modified:${RESET} ${data.topModifiedFiles.map(([f, n]) => `${f} (${n}x)`).join(', ')}`)
		if (data.topViewedFiles.length > 0) console.log(`  ${CYAN}Viewed:${RESET}   ${data.topViewedFiles.map(([f, n]) => `${f} (${n}x)`).join(', ')}`)
	}

	if (data.mcpCalls && data.mcpCalls.total > 0) {
		console.log(`\n${BOLD}MCP Introspection Invocations:${RESET}`)
		console.log(`  katlux_inspect_project : ${data.mcpCalls.inspectProject} call(s)`)
		console.log(`  katlux_validate_code    : ${data.mcpCalls.validateCode} call(s)`)
		if (data.mcpCalls.otherMcp > 0) console.log(`  other MCP tools        : ${data.mcpCalls.otherMcp} call(s)`)
	}

	console.log(`\n${BOLD}Top 5 Largest Token Spikes in this Session:${RESET}`)
	data.spikes.forEach((spike, idx) => {
		console.log(`  ${idx + 1}. [Step #${spike.step_index}] ${YELLOW}${formatTokens(spike.tokens)} tokens${RESET} (${spike.type})`)
		console.log(`     ${DIM}"${spike.preview}..."${RESET}`)
	})

	if (showDetail) {
		console.log(`\n${BOLD}Full Step Chronology:${RESET}`)
		steps.forEach(s => {
			const c = resolveStepContent(s)
			const tok = estimateTokens(c)
			const preview = c.replace(/[\r\n\t]+/g, ' ').slice(0, 60).trim()
			console.log(`  [#${String(s.step_index).padStart(3)}] ${(s.type || 'OTHER').padEnd(20)} ${formatTokens(tok).padStart(8)} tokens ${DIM}${preview}${RESET}`)
		})
	} else {
		console.log(`\n${DIM}Commands:${RESET}`)
		console.log(`  • Weekly Report:    ${CYAN}npm run ai:tokens:report${RESET}`)
		console.log(`  • Browse list:      ${CYAN}npm run ai:tokens -- -p 1${RESET}`)
		console.log(`  • Search topic:     ${CYAN}npm run ai:tokens -- -s "<keyword>"${RESET}`)
		console.log(`  • View step log:    ${CYAN}npm run ai:tokens -- ${convIndex} -d${RESET}\n`)
	}
}

/** Parses `--ide <name>` or `--ide=<name>` from CLI args (defaults to `antigravity`). */
export function parseIdeArg(args = []) {
	for (let i = 0; i < args.length; i++) {
		const arg = args[i]
		if (arg.startsWith('--ide=')) {
			return arg.slice('--ide='.length).trim() || 'antigravity'
		}
		if (arg === '--ide' && args[i + 1] && !args[i + 1].startsWith('-')) {
			return args[i + 1].trim()
		}
	}
	return 'antigravity'
}

/** CLI argument parser and dispatcher for `katlux-tokens`. */
export function runAiTokensCli(args = process.argv.slice(2)) {
	if (args.includes('-h') || args.includes('--help')) {
		console.log(`Usage: ai-tokens [options] [index|id]`)
		console.log(`  --ide <name>        IDE transcript adapter (${SUPPORTED_IDES.join(' | ')}, default: antigravity)`)
		console.log(`  -P, --project <name> Filter by project name (or 'current' / '.')`)
		console.log(`  --projects          List all detected projects`)
		console.log(`  -r, --report        Generate weekly token report`)
		console.log(`  -w, --week <YYYY-Www> Filter weekly report`)
		console.log(`  --md, --save        Output Markdown / save report`)
		console.log(`  -s, --search <q>    Search conversations`)
		console.log(`  -p, --page <n>      Paginated list view`)
		console.log(`  -l, --limit <n>     Items per page (default: 100)`)
		console.log(`  -d, --detail        Show full step chronology`)
		process.exit(0)
	}

	const ideName = parseIdeArg(args)
	let adapter
	try {
		adapter = getIdeAdapter(ideName)
	} catch (err) {
		console.log(`${RED}${err.message}${RESET}`)
		process.exit(1)
	}

	const showDetail = args.includes('-d') || args.includes('--detail')

	let projectFilter = ''
	const prjArgIdx = args.findIndex(a => a === '-P' || a === '--project')
	const rawProjectArg = prjArgIdx !== -1 && args[prjArgIdx + 1] && !args[prjArgIdx + 1].startsWith('-')
		? args[prjArgIdx + 1]
		: ''
	if (rawProjectArg) {
		projectFilter = rawProjectArg === 'current' || rawProjectArg === '.'
			? basename(process.cwd())
			: rawProjectArg
	}

	if (args.includes('--projects') || (args.includes('-P') && !projectFilter)) {
		const all = adapter.getConversations().map(c => ({ ...c, preview: adapter.getConversationPreviewFast(c.path) }))
		listDetectedProjects(all, adapter)
		process.exit(0)
	}

	const isReport = args.includes('--report') || args.includes('-r') || args.includes('--weekly')
	const asMarkdown = args.includes('--md') || args.includes('--markdown')
	const saveFile = args.includes('--save')

	let weekFilter = ''
	const weekArgIdx = args.findIndex(a => a === '-w' || a === '--week')
	if (weekArgIdx !== -1 && args[weekArgIdx + 1]) weekFilter = args[weekArgIdx + 1]

	if (isReport || weekFilter) {
		generateWeekReport({ weekFilter, projectFilter, asMarkdown, saveFile, adapter })
		process.exit(0)
	}

	let rawSearchArg = ''
	let searchQuery = ''
	const searchArgIdx = args.findIndex(a => a === '-s' || a === '--search' || a === '-q')
	if (searchArgIdx !== -1 && args[searchArgIdx + 1]) {
		rawSearchArg = args[searchArgIdx + 1]
		searchQuery = rawSearchArg.toLowerCase()
	}

	let page = 1
	const pageArgIdx = args.findIndex(a => a === '-p' || a === '--page')
	const rawPageArg = pageArgIdx !== -1 && args[pageArgIdx + 1] ? args[pageArgIdx + 1] : ''
	if (rawPageArg) page = Math.max(1, parseInt(rawPageArg, 10) || 1)

	let limit = 100
	const limitArgIdx = args.findIndex(a => a === '-l' || a === '--limit')
	const rawLimitArg = limitArgIdx !== -1 && args[limitArgIdx + 1] ? args[limitArgIdx + 1] : ''
	if (rawLimitArg) limit = Math.max(1, parseInt(rawLimitArg, 10) || 100)

	const allConversations = adapter.getConversations()
	if (allConversations.length === 0) {
		console.log(`${RED}${adapter.emptyMessage}${RESET}`)
		process.exit(1)
	}

	const consumedValueIndices = new Set()
	for (const idx of [prjArgIdx, weekArgIdx, searchArgIdx, pageArgIdx, limitArgIdx]) {
		if (idx !== -1 && args[idx + 1]) consumedValueIndices.add(idx + 1)
	}
	const ideFlagIdx = args.findIndex(a => a === '--ide')
	if (ideFlagIdx !== -1 && args[ideFlagIdx + 1] && !args[ideFlagIdx + 1].startsWith('-')) {
		consumedValueIndices.add(ideFlagIdx + 1)
	}

	const positionalArgs = args.filter((a, idx) => !a.startsWith('-') && !consumedValueIndices.has(idx))
	const targetArg = positionalArgs[0]
	const targetIndex = targetArg && /^\d+$/.test(targetArg) ? parseInt(targetArg, 10) : null
	const isExplicitList = args.includes('--list') || pageArgIdx !== -1 || searchArgIdx !== -1 || projectFilter !== ''

	if ((isExplicitList && !targetIndex) || (searchQuery && !targetIndex)) {
		const mappedConversations = allConversations.map((c, i) => {
			let cachedPreview
			return {
				...c,
				originalIndex: i + 1,
				get preview() {
					if (!cachedPreview) {
						cachedPreview = adapter.getConversationPreviewFast(c.path, searchQuery)
					}
					return cachedPreview
				}
			}
		})

		const projectFiltered = projectFilter
			? mappedConversations.filter(c => c.preview.project.toLowerCase().includes(projectFilter.toLowerCase()))
			: mappedConversations

		const filteredConversations = searchQuery
			? projectFiltered.filter(c =>
				c.id.toLowerCase().includes(searchQuery) ||
				(c.preview.fullTitle && c.preview.fullTitle.toLowerCase().includes(searchQuery)) ||
				c.preview.matchesSearch
			)
			: projectFiltered

		renderConversationListView({ filteredConversations, projectFilter, searchQuery, page, limit })
		process.exit(0)
	}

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
			console.log(`Run ${CYAN}npm run ai:tokens -- -p 1${RESET} to view all conversations.`)
			process.exit(1)
		}
		selectedConv = found
	}

	renderSingleConversationDetailView(selectedConv, allConversations, showDetail, adapter)
}

