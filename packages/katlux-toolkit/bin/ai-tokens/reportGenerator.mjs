import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
	ANSI,
	formatTokens,
	getWeekDateRange
} from './formatAndDates.mjs'
import { getIdeAdapter } from './adapters/index.mjs'

const { RESET, BOLD, DIM, CYAN, GREEN, YELLOW, RED } = ANSI

/** Prints all detected workspace projects with session counts and token totals. */
export function listDetectedProjects(conversations, adapter = getIdeAdapter('antigravity')) {
	const headerTitle = `DETECTED ${adapter.displayName.toUpperCase()} PROJECTS`.padStart(48).padEnd(76)
	console.log(`\n${BOLD}╭──────────────────────────────────────────────────────────────────────────────╮${RESET}`)
	console.log(`${BOLD}│${headerTitle}│${RESET}`)
	console.log(`${BOLD}╰──────────────────────────────────────────────────────────────────────────────╯${RESET}`)

	const projectMap = new Map()
	conversations.forEach(c => {
		const prj = c.preview.project
		if (prj === 'Unknown' || c.preview.rawSize === 0) return
		if (!projectMap.has(prj)) projectMap.set(prj, { name: prj, count: 0, tokens: 0, latest: c.mtime })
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
		console.log(`  • View ${p.name}: ${CYAN}npm run ai:tokens -- -P ${p.name} --report${RESET}`)
	}
	console.log()
}

/** Generates week-by-week Markdown and visual terminal reports across conversations. */
export function generateWeekReport({ weekFilter = '', projectFilter = '', asMarkdown = false, saveFile = false, adapter = getIdeAdapter('antigravity') }) {
	const all = adapter.getConversations()
	if (all.length === 0) {
		console.log(`${RED}${adapter.emptyMessage}${RESET}`)
		return
	}

	const totalConversations = all.length
	const mapped = all.map((c, i) => ({
		...c,
		originalIndex: i + 1,
		preview: adapter.getConversationPreviewFast(c.path)
	}))

	let filtered = mapped
	if (projectFilter) {
		const q = projectFilter.toLowerCase()
		filtered = mapped.filter(c => c.preview.project.toLowerCase().includes(q))
		if (filtered.length === 0) {
			console.log(`\n${RED}No sessions found for project matching "${projectFilter}".${RESET}`)
			console.log(`Run ${CYAN}npm run ai:tokens -- --projects${RESET} to view all detected projects.\n`)
			return
		}
	}
	const otherProjectCount = totalConversations - filtered.length

	const weekScoped = weekFilter
		? filtered.filter(c => c.weekKey.toLowerCase().includes(weekFilter.toLowerCase()))
		: filtered
	const otherWeekCount = filtered.length - weekScoped.length

	let emptyCount = 0
	const activeConversations = []
	weekScoped.forEach(conv => {
		if (!conv.preview || conv.preview.rawSize === 0) {
			emptyCount++
		} else {
			activeConversations.push(conv)
		}
	})

	const weeklyMap = new Map()

	activeConversations.forEach(conv => {
		const wk = conv.weekKey
		if (!weeklyMap.has(wk)) {
			weeklyMap.set(wk, { weekKey: wk, dateRange: getWeekDateRange(wk), dirs: [] })
		}
		weeklyMap.get(wk).dirs.push(conv)
	})

	let analyzedSessionCount = 0
	let trivialSkippedCount = 0
	const weeklyStats = []
	for (const [wk, entry] of weeklyMap.entries()) {
		const analyzedSessions = []
		for (const d of entry.dirs) {
			const steps = adapter.parseTranscript(d.path)
			if (!steps || steps.length === 0) {
				emptyCount++
				continue
			}
			analyzedSessions.push(adapter.analyzeSession(steps, d.id, d.mtime, d.preview.project))
		}
		if (analyzedSessions.length === 0) continue

		const realTasks = analyzedSessions.filter(s => s.totalSteps >= 6)
		const targetSessions = realTasks.length > 0 ? realTasks : analyzedSessions
		const trivialCount = analyzedSessions.length - targetSessions.length
		trivialSkippedCount += trivialCount
		const count = targetSessions.length
		analyzedSessionCount += count
		const sum = (fn) => targetSessions.reduce((s, x) => s + fn(x), 0)
		const avg = (fn) => Math.round(sum(fn) / count)

		const avgInputTokens = avg(s => s.inputTokens)
		const avgCumulativeInputTokens = avg(s => s.cumulativeInputTokens ?? s.inputTokens)
		const avgOutputTokens = avg(s => s.outputTokens)
		const avgReasoningTokens = avg(s => s.reasoningTokens || 0)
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
			avgTotalTokens: avg(s => s.totalTokens),
			avgCumulativeInputTokens,
			avgOutputTokens,
			avgReasoningTokens,
			avgTouchedLoc: avg(s => s.touchedLoc || 0),
			avgRunCmdTokens: avg(s => s.categories.RUN_COMMAND?.tokens || 0),
			avgViewFileTokens: avg(s => s.categories.VIEW_FILE?.tokens || 0),
			avgMcpTokens: avg(s => s.categories.MCP_TOOL?.tokens || 0),
			avgMcpCalls: avg(s => s.mcpCalls?.total || 0),
			avgSteps: avg(s => s.totalSteps),
			claudeCost: ((avgCumulativeInputTokens / 1_000_000) * 3.00 + ((avgOutputTokens + avgReasoningTokens) / 1_000_000) * 15.00).toFixed(2),
			geminiCost: ((avgCumulativeInputTokens / 1_000_000) * 0.35 + ((avgOutputTokens + avgReasoningTokens) / 1_000_000) * 1.05).toFixed(3),
			rawClaudeCost: ((avgInputTokens / 1_000_000) * 3.00 + ((avgOutputTokens + avgReasoningTokens) / 1_000_000) * 15.00).toFixed(2),
			categories: weekCategories,
			topViewed: [...weekViewedFiles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
			topModified: [...weekModifiedFiles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
		})
	}

	weeklyStats.sort((a, b) => b.weekKey.localeCompare(a.weekKey))
	for (let i = 0; i < weeklyStats.length; i++) {
		const current = weeklyStats[i]
		const prior = weeklyStats[i + 1]
		current.wowPct = prior && prior.avgTotalTokens > 0
			? (((current.avgTotalTokens - prior.avgTotalTokens) / prior.avgTotalTokens) * 100).toFixed(1)
			: null
	}

	const breakdownParts = [
		`${emptyCount} empty`,
		`${trivialSkippedCount} trivial skipped`
	]
	if (otherProjectCount > 0) breakdownParts.push(`${otherProjectCount} other projects`)
	if (otherWeekCount > 0) breakdownParts.push(`${otherWeekCount} other weeks`)
	const reconciliationSummary = `${analyzedSessionCount} sessions analyzed of ${totalConversations} total conversations (${breakdownParts.join(', ')})`

	const projectLabel = projectFilter ? `Project: ${projectFilter}` : 'All Projects'
	const md = [
		`# Antigravity AI Token Usage: Week-by-Week Report`,
		`*Scope: ${projectLabel} | ${reconciliationSummary} across ${weeklyStats.length} calendar weeks*\n`,
		`## 1. Week-by-Week Token & Efficiency Progression\n`,
		`| Calendar Week | Date Range | Tasks | Avg Payload / Task | Avg Cumul. Input | Avg Reasoning | Avg File View | Avg MCP Tokens | Avg Steps | Avg Cost (Claude) | WoW Trend |`,
		`| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`
	]

	weeklyStats.forEach((w, idx) => {
		const isCurrent = idx === 0 ? ' **(Current)**' : ''
		const wowStr = w.wowPct !== null ? `${Number(w.wowPct) <= 0 ? w.wowPct + '%' : '+' + w.wowPct + '%'}` : '—'
		md.push(`| **${w.weekKey}**${isCurrent} | ${w.dateRange} | ${w.sessionCount} | **${formatTokens(w.avgTotalTokens)}** | ${formatTokens(w.avgCumulativeInputTokens)} | ${formatTokens(w.avgReasoningTokens)} | ${formatTokens(w.avgViewFileTokens)} | ${formatTokens(w.avgMcpTokens)} | ${w.avgSteps} | $${w.claudeCost} | ${wowStr} |`)
	})
	md.push('', `## 2. Weekly Details & Most Frequent Files\n`)

	weeklyStats.forEach(w => {
		const trivialSuffix = w.trivialCount > 0 ? ` (+${w.trivialCount} trivial)` : ''
		md.push(`### ${w.weekKey} (${w.dateRange}) — ${w.sessionCount} Tasks${trivialSuffix} | Avg ${formatTokens(w.avgTotalTokens)} Payload | Cumul. Input ${formatTokens(w.avgCumulativeInputTokens)} | Reasoning ${formatTokens(w.avgReasoningTokens)} | Cost $${w.claudeCost}`)
		if (w.topViewed.length > 0) md.push(`- **Most Read Files:** ${w.topViewed.map(([f, n]) => `\`${f}\` (${n}x)`).join(', ')}`)
		if (w.topModified.length > 0) md.push(`- **Most Edited Files:** ${w.topModified.map(([f, n]) => `\`${f}\` (${n}x)`).join(', ')}`)
		const totalWeekTokens = Object.values(w.categories).reduce((s, x) => s + x.tokens, 0)
		const catPcts = Object.values(w.categories).filter(c => c.tokens > 0).sort((a, b) => b.tokens - a.tokens)
			.map(c => `${c.label}: ${((c.tokens / totalWeekTokens) * 100).toFixed(0)}%`).slice(0, 4).join(' | ')
		if (catPcts) md.push(`- **Key Categories:** ${catPcts}`)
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

	console.log(`\n${BOLD}╭──────────────────────────────────────────────────────────────────────────────╮${RESET}`)
	console.log(`${BOLD}│             ANTIGRAVITY AI TOKEN USAGE: WEEK-BY-WEEK REPORT                  │${RESET}`)
	console.log(`${BOLD}╰──────────────────────────────────────────────────────────────────────────────╯${RESET}`)
	console.log(`  Scope: ${BOLD}${projectLabel}${RESET} — ${reconciliationSummary} across ${weeklyStats.length} calendar weeks\n`)
	console.log(`${BOLD}1. WEEK-BY-WEEK PROGRESSION TABLE${RESET}`)
	console.log(`  ${'WEEK'.padEnd(10)} ${'DATE RANGE'.padEnd(16)} ${'TASKS'.padStart(5)} ${'PAYLOAD'.padStart(8)} ${'CUMUL IN'.padStart(9)} ${'REASON'.padStart(8)} ${'VIEW'.padStart(7)} ${'MCP'.padStart(7)} ${'STEPS'.padStart(5)} ${'COST'.padStart(7)}  ${'WoW TREND'.padStart(9)}`)
	console.log(`  ${'─'.repeat(10)} ${'─'.repeat(16)} ${'─'.repeat(5)} ${'─'.repeat(8)} ${'─'.repeat(9)} ${'─'.repeat(8)} ${'─'.repeat(7)} ${'─'.repeat(7)} ${'─'.repeat(5)} ${'─'.repeat(7)}  ${'─'.repeat(9)}`)

	weeklyStats.forEach((w, idx) => {
		const isCurrent = idx === 0
		const weekLabel = (w.weekKey.replace('2026-', '') + (isCurrent ? '*' : '')).padEnd(10)
		const wowColor = w.wowPct && Number(w.wowPct) <= 0 ? GREEN : (w.wowPct ? RED : DIM)
		const wowStr = w.wowPct !== null ? (Number(w.wowPct) <= 0 ? w.wowPct + '%' : '+' + w.wowPct + '%') : '—'
		console.log(
			`  ${isCurrent ? GREEN : CYAN}${weekLabel}${RESET} ` +
			`${w.dateRange.padEnd(16)} ${String(w.sessionCount).padStart(5)} ` +
			`${BOLD}${formatTokens(w.avgTotalTokens).padStart(8)}${RESET} ` +
			`${formatTokens(w.avgCumulativeInputTokens).padStart(9)} ` +
			`${formatTokens(w.avgReasoningTokens).padStart(8)} ` +
			`${formatTokens(w.avgViewFileTokens).padStart(7)} ` +
			`${formatTokens(w.avgMcpTokens).padStart(7)} ${String(w.avgSteps).padStart(5)} ` +
			`${('$' + w.claudeCost).padStart(7)}  ${wowColor}${wowStr.padStart(9)}${RESET}`
		)
	})

	console.log(`  ${DIM}* Current calendar week. Costs estimated using Claude 3.5 Sonnet (cumulative input + output + reasoning).${RESET}\n`)
	console.log(`${BOLD}2. WEEKLY DETAILS & MOST FREQUENT FILES${RESET}`)
	weeklyStats.forEach(w => {
		const totalWeekTokens = Object.values(w.categories).reduce((s, x) => s + x.tokens, 0)
		const trivialSuffix = w.trivialCount > 0 ? ` (+${w.trivialCount} trivial)` : ''
		console.log(`  ${CYAN}${BOLD}[Week ${w.weekKey}: ${w.dateRange}]${RESET} — ${w.sessionCount} Tasks${trivialSuffix} | Avg ${formatTokens(w.avgTotalTokens)} Payload | Cumul. In: ${formatTokens(w.avgCumulativeInputTokens)} | Reason: ${formatTokens(w.avgReasoningTokens)} | Steps: ${w.avgSteps}`)
		if (w.topViewed.length > 0) console.log(`    ${CYAN}Most Read:${RESET}   ${w.topViewed.map(([f, n]) => `${f} (${n}x)`).join(', ')}`)
		if (w.topModified.length > 0) console.log(`    ${YELLOW}Most Edited:${RESET} ${w.topModified.map(([f, n]) => `${f} (${n}x)`).join(', ')}`)
		const topCats = Object.values(w.categories).filter(c => c.tokens > 0).sort((a, b) => b.tokens - a.tokens)
			.slice(0, 4).map(c => `${c.label}: ${((c.tokens / totalWeekTokens) * 100).toFixed(0)}%`).join(' | ')
		if (topCats) console.log(`    ${DIM}Categories:${RESET}  ${DIM}${topCats}${RESET}`)
		console.log()
	})

	console.log(`${DIM}Commands:${RESET}`)
	console.log(`  • Filter project:    ${CYAN}npm run ai:tokens -- -P <projectName> --report${RESET}`)
	console.log(`  • List projects:     ${CYAN}npm run ai:tokens -- --projects${RESET}`)
	console.log(`  • Save as Markdown:  ${CYAN}npm run ai:tokens -- --report --save${RESET}`)
	console.log(`  • Filter single week:${CYAN}npm run ai:tokens -- -w W43${RESET}`)
	console.log(`  • Browse sessions:   ${CYAN}npm run ai:tokens -- -p 1${RESET}`)
	console.log(`  • Compare A/B runs:  ${CYAN}npm run ai:tokens -- --compare <baseline> <katlux>${RESET}\n`)
}

function buildComparisonMetricRow(key, label, unit, baselineVal, katluxVal, { lowerIsBetter = true } = {}) {
	const baseline = Number.isFinite(baselineVal) ? baselineVal : 0
	const katlux = Number.isFinite(katluxVal) ? katluxVal : 0
	const delta = katlux - baseline
	const deltaPct = baseline > 0
		? Number(((delta / baseline) * 100).toFixed(1))
		: (katlux > 0 ? 100 : null)
	return {
		key,
		label,
		unit,
		baseline,
		katlux,
		delta,
		deltaPct,
		lowerIsBetter
	}
}

function formatMetricValue(val, unit) {
	if (unit === 'tokens') return formatTokens(val)
	if (unit === 'usd') return `$${val.toFixed(4)}`
	return (val || 0).toLocaleString()
}

function formatDeltaValue(delta, unit) {
	if (delta === 0) return unit === 'usd' ? '$0.0000' : '0'
	const sign = delta > 0 ? '+' : '-'
	const absVal = Math.abs(delta)
	if (unit === 'tokens') return `${sign}${formatTokens(absVal)}`
	if (unit === 'usd') return `${sign}$${absVal.toFixed(4)}`
	return `${sign}${absVal.toLocaleString()}`
}

function formatDeltaPct(deltaPct) {
	if (deltaPct === null || deltaPct === undefined) return '—'
	const sign = deltaPct > 0 ? '+' : ''
	return `${sign}${deltaPct.toFixed(1)}%`
}

function computeSessionClaudeCost(session) {
	const input = session.cumulativeInputTokens ?? session.inputTokens ?? 0
	const output = (session.outputTokens ?? 0) + (session.reasoningTokens ?? 0)
	return (input / 1_000_000) * 3.00 + (output / 1_000_000) * 15.00
}

/**
 * Computes side-by-side comparison deltas between a baseline (Without Katlux)
 * and a With Katlux session across cumulative input, output, reasoning, turns, MCP calls, and touched LOC.
 */
export function buildComparisonMetrics(baselineSession, katluxSession, options = {}) {
	const baselineLabel = options.baselineLabel || baselineSession.conversationId || 'Baseline'
	const katluxLabel = options.katluxLabel || katluxSession.conversationId || 'With Katlux'

	const rows = [
		buildComparisonMetricRow(
			'cumulativeInputTokens',
			'Cumulative Input Tokens',
			'tokens',
			baselineSession.cumulativeInputTokens ?? baselineSession.inputTokens ?? 0,
			katluxSession.cumulativeInputTokens ?? katluxSession.inputTokens ?? 0
		),
		buildComparisonMetricRow(
			'outputTokens',
			'Output Tokens',
			'tokens',
			baselineSession.outputTokens ?? 0,
			katluxSession.outputTokens ?? 0
		),
		buildComparisonMetricRow(
			'reasoningTokens',
			'Reasoning Tokens',
			'tokens',
			baselineSession.reasoningTokens ?? 0,
			katluxSession.reasoningTokens ?? 0
		),
		buildComparisonMetricRow(
			'turnCount',
			'Turn Count',
			'count',
			baselineSession.turnCount ?? baselineSession.userTurns ?? 0,
			katluxSession.turnCount ?? katluxSession.userTurns ?? 0
		),
		buildComparisonMetricRow(
			'mcpCalls',
			'MCP Calls',
			'count',
			baselineSession.mcpCalls?.total ?? 0,
			katluxSession.mcpCalls?.total ?? 0,
			{ lowerIsBetter: false }
		),
		buildComparisonMetricRow(
			'touchedLoc',
			'Touched LOC',
			'count',
			baselineSession.touchedLoc ?? 0,
			katluxSession.touchedLoc ?? 0
		)
	]

	const secondaryRows = [
		buildComparisonMetricRow(
			'rawPayloadTokens',
			'Raw Payload Tokens',
			'tokens',
			baselineSession.totalTokens ?? 0,
			katluxSession.totalTokens ?? 0
		),
		buildComparisonMetricRow(
			'estimatedClaudeCost',
			'Est. API Cost (Claude)',
			'usd',
			computeSessionClaudeCost(baselineSession),
			computeSessionClaudeCost(katluxSession)
		)
	]

	return {
		baselineLabel,
		katluxLabel,
		baseline: baselineSession,
		katlux: katluxSession,
		rows,
		secondaryRows,
		formatMetricValue,
		formatDeltaValue,
		formatDeltaPct
	}
}

/**
 * Generates a Markdown (and optional file-saved) A/B comparison report for `--compare <baseline> <katlux>`.
 */
export function generateComparisonReport({
	baseline,
	katlux,
	baselineLabel,
	katluxLabel,
	asMarkdown = false,
	saveFile = false
}) {
	const data = buildComparisonMetrics(baseline, katlux, { baselineLabel, katluxLabel })

	const md = [
		`# With vs Without Katlux Token Benchmark Comparison`,
		``,
		`- **Baseline (Without Katlux):** \`${data.baselineLabel}\` — ${baseline.sessionTitle || '(no title)'} (${baseline.project || 'Unknown'})`,
		`- **With Katlux (+ MCP):** \`${data.katluxLabel}\` — ${katlux.sessionTitle || '(no title)'} (${katlux.project || 'Unknown'})`,
		``,
		`| Metric | Baseline (Without Katlux) | With Katlux (+ MCP) | Delta | Change |`,
		`| :--- | :---: | :---: | :---: | :---: |`
	]

	for (const row of [...data.rows, ...data.secondaryRows]) {
		md.push(
			`| ${row.label} | ${formatMetricValue(row.baseline, row.unit)} | ${formatMetricValue(row.katlux, row.unit)} | ${formatDeltaValue(row.delta, row.unit)} | ${formatDeltaPct(row.deltaPct)} |`
		)
	}

	const markdown = md.join('\n')
	if (saveFile) {
		const outPath = resolve(process.cwd(), 'token-comparison.md')
		writeFileSync(outPath, markdown + '\n', 'utf-8')
		console.log(`${GREEN}✓ Comparison report saved to ${outPath}${RESET}\n`)
	}
	if (asMarkdown) {
		console.log(markdown)
	}

	return { ...data, markdown }
}

