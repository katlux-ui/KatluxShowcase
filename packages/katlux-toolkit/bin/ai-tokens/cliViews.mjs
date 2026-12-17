import { existsSync, readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import {
	ANSI,
	estimateTokens,
	formatBytes,
	formatDateTime,
	formatTokens,
	padTopicEnd,
	TOPIC_COLUMN_WIDTH
} from './formatAndDates.mjs'
import {
	claudeCodeAdapter,
	codexAdapter,
	cursorAdapter,
	getIdeAdapter,
	SUPPORTED_IDES
} from './adapters/index.mjs'
import {
	generateComparisonReport,
	generateWeekReport,
	listDetectedProjects
} from './reportGenerator.mjs'
import { analyzeSession, resolveStepContent } from './transcriptParser.mjs'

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
	console.log(`  ${BOLD}Total Steps:${RESET}        ${data.totalSteps} recorded steps (${data.turnCount ?? data.userPrompts.length} model turns, ${data.userPrompts.length} user requests)`)
	console.log(`  ${BOLD}Touched LOC:${RESET}        ${data.touchedLoc ?? 0} lines`)
	console.log(`  ${BOLD}Transcript Size:${RESET}    ${formatBytes(data.totalChars)} total characters\n`)

	const cumulInput = data.cumulativeInputTokens ?? data.inputTokens
	const reasoningTok = data.reasoningTokens ?? 0
	const usageSourceLabel = data.nativeUsage?.hasNativeUsage ? 'native IDE usage' : 'estimated multi-turn'
	console.log(`${BOLD}Token Summary (Estimated BPE & Multi-Turn Context):${RESET}`)
	console.log(`  ${GREEN}● Total Payload:${RESET}     ${BOLD}${formatTokens(data.totalTokens)}${RESET} tokens (~${data.totalTokens.toLocaleString()})`)
	console.log(`  ${BLUE}↳ Input Payload:${RESET}     ${formatTokens(data.inputTokens)} tokens (${Math.round((data.inputTokens / data.totalTokens) * 100 || 0)}%)`)
	console.log(`  ${CYAN}↳ Cumulative Input:${RESET}  ${BOLD}${formatTokens(cumulInput)}${RESET} tokens (${data.contextAmplification ?? 1}x context amplification, ${usageSourceLabel})`)
	if (data.nativeUsage?.cachedInputTokens > 0) {
		console.log(`    ${DIM}↳ Cached Input:${RESET}    ${formatTokens(data.nativeUsage.cachedInputTokens)} tokens (native)`)
	}
	console.log(`  ${MAGENTA}↳ Output (Code):${RESET}     ${formatTokens(data.outputTokens)} tokens (${Math.round((data.outputTokens / data.totalTokens) * 100 || 0)}%)`)
	console.log(`  ${YELLOW}↳ Reasoning/Think:${RESET}   ${formatTokens(reasoningTok)} tokens (${Math.round((reasoningTok / data.totalTokens) * 100 || 0)}%)\n`)

	const billedOutput = data.outputTokens + reasoningTok
	console.log(`${BOLD}Approximate Model Cost (multi-turn cumulative context):${RESET}`)
	const geminiCost = ((cumulInput / 1_000_000) * 0.35 + (billedOutput / 1_000_000) * 1.05).toFixed(4)
	const claudeCost = ((cumulInput / 1_000_000) * 3.00 + (billedOutput / 1_000_000) * 15.00).toFixed(4)
	const gptCost = ((cumulInput / 1_000_000) * 2.50 + (billedOutput / 1_000_000) * 10.00).toFixed(4)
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
		.filter(([, cat]) => cat.count > 0)
		.sort((a, b) => b[1].tokens - a[1].tokens)
		.forEach(([, cat]) => {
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

/** Parses `--compare <baseline> <katlux>` (or `--compare=<baseline>,<katlux>`) from CLI args. */
export function parseCompareArgs(args = []) {
	for (let i = 0; i < args.length; i++) {
		const arg = args[i]
		if (arg.startsWith('--compare=')) {
			const parts = arg.slice('--compare='.length).split(',').map(s => s.trim()).filter(Boolean)
			if (parts.length < 2) {
				throw new Error('Usage: --compare <baseline> <katlux> (two session IDs, indices, or transcript paths required)')
			}
			return { baseline: parts[0], katlux: parts[1] }
		}
		if (arg === '--compare') {
			const first = args[i + 1]
			const second = args[i + 2]
			if (!first || first.startsWith('-') || !second || second.startsWith('-')) {
				throw new Error('Usage: --compare <baseline> <katlux> (two session IDs, indices, or transcript paths required)')
			}
			return { baseline: first.trim(), katlux: second.trim() }
		}
	}
	return null
}

function detectFileAdapter(filePath, preferredAdapter) {
	if (preferredAdapter && preferredAdapter.name !== 'antigravity') {
		return preferredAdapter
	}
	const raw = readFileSync(filePath, 'utf8')
	for (const line of raw.split('\n')) {
		const trimmed = line.trim()
		if (!trimmed) continue
		try {
			const obj = JSON.parse(trimmed)
			if (obj.type === 'session_meta' || obj.type === 'response_item' || obj.type === 'event_msg') {
				return codexAdapter
			}
			if (obj.role === 'user' || obj.role === 'assistant') {
				return cursorAdapter
			}
			if (obj.type === 'user' || obj.type === 'assistant' || obj.message?.role) {
				return claudeCodeAdapter
			}
			return null
		} catch {
			return null
		}
	}
	return null
}

function parseRawJsonlFile(filePath) {
	const raw = readFileSync(filePath, 'utf8')
	const steps = []
	for (const line of raw.split('\n')) {
		const trimmed = line.trim()
		if (!trimmed) continue
		try {
			steps.push(JSON.parse(trimmed))
		} catch { /* skip malformed line */ }
	}
	return steps
}

/** Resolves a conversation index, ID prefix, directory, or JSONL file path into an analyzed session. */
export function resolveSessionForCompare(target, allConversations = [], adapter = getIdeAdapter('antigravity')) {
	if (existsSync(target)) {
		const stat = statSync(target)
		if (stat.isDirectory()) {
			const steps = adapter.parseTranscript(target)
			if (steps) {
				const preview = adapter.getConversationPreviewFast(target)
				return {
					label: basename(target),
					session: adapter.analyzeSession(steps, basename(target), stat.mtime, preview.project)
				}
			}
			const directTranscript = join(target, 'transcript.jsonl')
			if (existsSync(directTranscript)) {
				const directSteps = parseRawJsonlFile(directTranscript)
				return {
					label: basename(target),
					session: analyzeSession(directSteps, basename(target), stat.mtime)
				}
			}
			throw new Error(`No transcript found in directory "${target}".`)
		}

		const fileAdapter = detectFileAdapter(target, adapter)
		if (fileAdapter) {
			const steps = fileAdapter.parseTranscript(target)
			if (!steps) throw new Error(`Unable to parse transcript file "${target}".`)
			const preview = fileAdapter.getConversationPreviewFast(target)
			return {
				label: basename(target),
				session: fileAdapter.analyzeSession(steps, basename(target), stat.mtime, preview.project)
			}
		}
		const rawSteps = parseRawJsonlFile(target)
		return {
			label: basename(target),
			session: analyzeSession(rawSteps, basename(target), stat.mtime)
		}
	}

	if (/^\d+$/.test(target)) {
		const idx = parseInt(target, 10)
		const conv = allConversations[idx - 1]
		if (!conv) {
			throw new Error(`Invalid conversation index #${idx}. Available: 1 to ${allConversations.length}.`)
		}
		const steps = adapter.parseTranscript(conv.path)
		if (!steps) throw new Error(`No transcript found for conversation ${conv.id}.`)
		const preview = adapter.getConversationPreviewFast(conv.path)
		return {
			label: `#${idx} (${conv.id.slice(0, 8)})`,
			session: adapter.analyzeSession(steps, conv.id, conv.mtime, preview.project)
		}
	}

	const found = allConversations.find(c => c.id.toLowerCase().startsWith(target.toLowerCase()))
	if (!found) {
		throw new Error(`Conversation or transcript path matching "${target}" not found.`)
	}
	const steps = adapter.parseTranscript(found.path)
	if (!steps) throw new Error(`No transcript found for conversation ${found.id}.`)
	const preview = adapter.getConversationPreviewFast(found.path)
	return {
		label: found.id.slice(0, 8),
		session: adapter.analyzeSession(steps, found.id, found.mtime, preview.project)
	}
}

/** Renders the side-by-side terminal comparison table for `--compare <baseline> <katlux>`. */
export function renderComparisonView({
	baseline,
	katlux,
	baselineLabel,
	katluxLabel,
	asMarkdown = false,
	saveFile = false
}) {
	const report = generateComparisonReport({
		baseline,
		katlux,
		baselineLabel,
		katluxLabel,
		asMarkdown,
		saveFile
	})

	if (asMarkdown) return report

	console.log(`\n${BOLD}╭──────────────────────────────────────────────────────────────────────────────────╮${RESET}`)
	console.log(`${BOLD}│              KATLUX A/B BENCHMARK COMPARISON (WITHOUT vs WITH KATLUX)            │${RESET}`)
	console.log(`${BOLD}╰──────────────────────────────────────────────────────────────────────────────────╯${RESET}`)
	console.log(`  ${BOLD}Baseline (Without Katlux):${RESET} ${YELLOW}${report.baselineLabel}${RESET} — ${baseline.sessionTitle || '(no title)'} (${baseline.project || 'Unknown'})`)
	console.log(`  ${BOLD}With Katlux (+ MCP):${RESET}       ${GREEN}${report.katluxLabel}${RESET} — ${katlux.sessionTitle || '(no title)'} (${katlux.project || 'Unknown'})\n`)

	console.log(`  ${'METRIC'.padEnd(26)} ${'BASELINE'.padStart(12)} ${'WITH KATLUX'.padStart(12)} ${'DELTA'.padStart(12)} ${'CHANGE'.padStart(10)}`)
	console.log(`  ${'─'.repeat(26)} ${'─'.repeat(12)} ${'─'.repeat(12)} ${'─'.repeat(12)} ${'─'.repeat(10)}`)

	for (const row of [...report.rows, ...report.secondaryRows]) {
		const baseStr = report.formatMetricValue(row.baseline, row.unit).padStart(12)
		const katStr = report.formatMetricValue(row.katlux, row.unit).padStart(12)
		const deltaStr = report.formatDeltaValue(row.delta, row.unit).padStart(12)
		const pctStr = report.formatDeltaPct(row.deltaPct).padStart(10)

		let deltaColor = DIM
		if (!row.lowerIsBetter) {
			deltaColor = row.delta > 0 ? CYAN : DIM
		} else if (row.delta < 0) {
			deltaColor = GREEN
		} else if (row.delta > 0) {
			deltaColor = RED
		}

		console.log(
			`  ${row.label.padEnd(26)} ${baseStr} ${BOLD}${katStr}${RESET} ${deltaColor}${deltaStr}${RESET} ${deltaColor}${pctStr}${RESET}`
		)
	}

	console.log(`\n  ${DIM}Tip: Add --md for Markdown table output or --save to write token-comparison.md.${RESET}\n`)
	return report
}

/** CLI argument parser and dispatcher for `katlux-tokens`. */
export function runAiTokensCli(args = process.argv.slice(2)) {
	if (args.includes('-h') || args.includes('--help')) {
		console.log(`Usage: ai-tokens [options] [index|id]`)
		console.log(`  --ide <name>                  IDE transcript adapter (${SUPPORTED_IDES.join(' | ')}, default: antigravity)`)
		console.log(`  --compare <baseline> <katlux> Side-by-side A/B delta comparison (IDs, indices, or paths)`)
		console.log(`  -P, --project <name>          Filter by project name (or 'current' / '.')`)
		console.log(`  --projects                    List all detected projects`)
		console.log(`  -r, --report                  Generate weekly token report`)
		console.log(`  -w, --week <YYYY-Www>         Filter weekly report`)
		console.log(`  --md, --save                  Output Markdown / save report`)
		console.log(`  -s, --search <q>              Search conversations`)
		console.log(`  -p, --page <n>                Paginated list view`)
		console.log(`  -l, --limit <n>               Items per page (default: 100)`)
		console.log(`  -d, --detail                  Show full step chronology`)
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

	const asMarkdown = args.includes('--md') || args.includes('--markdown')
	const saveFile = args.includes('--save')

	let compareTargets = null
	try {
		compareTargets = parseCompareArgs(args)
	} catch (err) {
		console.log(`${RED}${err.message}${RESET}`)
		process.exit(1)
	}

	if (compareTargets) {
		const allConversations = (!existsSync(compareTargets.baseline) || !existsSync(compareTargets.katlux))
			? adapter.getConversations()
			: []
		try {
			const baseResolved = resolveSessionForCompare(compareTargets.baseline, allConversations, adapter)
			const katluxResolved = resolveSessionForCompare(compareTargets.katlux, allConversations, adapter)
			renderComparisonView({
				baseline: baseResolved.session,
				katlux: katluxResolved.session,
				baselineLabel: baseResolved.label,
				katluxLabel: katluxResolved.label,
				asMarkdown,
				saveFile
			})
			process.exit(0)
		} catch (err) {
			console.log(`${RED}${err.message}${RESET}`)
			process.exit(1)
		}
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

