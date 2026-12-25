#!/usr/bin/env node
/**
 * @katlux/mcp-workflow — katlux-tasks CLI
 *
 * Human-friendly CLI for viewing, filtering, sorting, and inspecting todo/ tasks
 * and milestones using @katlux/mcp-workflow's canonical parser and index helpers.
 *
 * Usage:
 *   katlux-tasks [options]
 *   katlux-tasks <TASK-ID>
 *   npm run tasks -- [options]
 */

import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distPath = resolve(__dirname, '../dist/index.mjs')
const targetPath = existsSync(distPath)
	? distPath
	: resolve(__dirname, '../src/index.ts')

const TASK_ID_RE = /^(TASK|DEBT|BUG|FEAT|RFC)-\d+(?:-\d+)?$/i

let cachedWorkflowModule = null
async function loadWorkflowModule() {
	if (!cachedWorkflowModule) {
		const mod = await import(pathToFileURL(targetPath).href)
		if (typeof mod.loadNormalizedActiveTasks === 'function') {
			cachedWorkflowModule = mod
		} else {
			// unbuild --stub only re-exports `default`, hiding named exports; load src/index.ts via jiti
			const srcPath = resolve(__dirname, '../src/index.ts')
			if (!existsSync(srcPath)) {
				throw new Error('Could not find named exports in @katlux/mcp-workflow dist/index.mjs. Rebuild @katlux/mcp-workflow.')
			}
			try {
				const { createJiti } = await import('jiti')
				const jiti = createJiti(import.meta.url, { interopDefault: false })
				const srcMod = await jiti.import(srcPath)
				if (typeof srcMod?.loadNormalizedActiveTasks !== 'function') {
					throw new Error('Loaded source module is missing expected exports.')
				}
				cachedWorkflowModule = srcMod
			} catch {
				throw new Error(
					'@katlux/mcp-workflow is currently using an unbuild dev stub. Run `npm run build -w @katlux/mcp-workflow` and retry.'
				)
			}
		}
	}
	return cachedWorkflowModule
}

export function formatHelpText() {
	return [
		'katlux-tasks — View, filter, and inspect todo/ tasks and milestones',
		'',
		'Usage:',
		'  katlux-tasks [options]',
		'  katlux-tasks <TASK-ID>',
		'  npm run tasks -- [options]',
		'',
		'Default behavior:',
		'  Lists open ([ ] TODO) and ongoing ([~] IN PROGRESS) tasks ordered by',
		'  priority (P0 -> P3), then milestone, then ID.',
		'',
		'Options:',
		'  --status, -s <list>      Filter status (comma-separated: todo, in-progress,',
		'                           paused, closed, open, active, all). Default: todo,in-progress',
		'  --priority, -p <list>    Filter priority (P0..P3, critical, high, medium, low)',
		'  --milestone, -m <name>   Filter by milestone substring ("unscoped" for none)',
		'  --component, -c <text>   Filter by component or package substring',
		'  --sort <field>           Sort by: priority (default), milestone, id, status',
		'  --milestones             List milestones with task counts by status',
		'  --active-only            With --milestones, hide milestones with 0 active tasks',
		'  --migrate                Backfill Parent Task fields and ## Subtasks sections (idempotent)',
		'  --dry-run                With --migrate, preview changes without writing files',
		'  --id, -i <ID>            Show full task details (active or archived)',
		'  --limit <n>              Limit number of rows shown',
		'  --cwd <path>             Workspace root directory (default: current directory)',
		'  --json                   Output structured JSON',
		'  --help, -h               Show this help message',
		'',
		'Mutation options (require --id <ID> or positional <ID>):',
		'  --set-status <status>    Set task status (todo, in-progress, paused, closed)',
		'  --set-milestone <name>   Move task to target milestone',
		'  --notes <text>           Record verification/closeout notes',
		'  --check-criterion <ref>  Check criterion by 0-based index or text match (repeatable)',
		'  --uncheck-criterion <ref> Uncheck criterion by 0-based index or text match (repeatable)',
		'  --check-all              Check all acceptance criteria on the task',
		'  --archive                Archive a completed task to todo/archive/',
		'  --run-check              Opt-in: run project check command during mutation (default: off)',
		'  --run-test               Opt-in: run project test command during mutation (default: off)',
		'',
		'Examples:',
		'  npm run tasks',
		'  npm run tasks -- --priority P1 --milestone v0.4.0-alpha',
		'  npm run tasks -- --status all --sort milestone',
		'  npm run tasks -- --milestones',
		'  npm run tasks -- --milestones --active-only',
		'  npm run tasks -- --id <ID>',
		'  npm run tasks -- <ID> --set-status in-progress',
		'  npm run tasks -- <ID> --check-all --set-status closed --archive'
	].join('\n')
}

export function parseCliArgs(argv) {
	const args = {
		status: 'default',
		priority: undefined,
		milestone: undefined,
		component: undefined,
		sort: 'priority',
		milestones: false,
		activeOnly: false,
		migrate: false,
		dryRun: false,
		id: undefined,
		limit: undefined,
		cwd: undefined,
		json: false,
		help: false,
		archive: false,
		setMilestone: undefined,
		setStatus: undefined,
		notes: undefined,
		checkCriterion: [],
		uncheckCriterion: [],
		checkAll: false,
		runCheck: false,
		runTest: false
	}
	const errors = []
	const validSorts = new Set(['priority', 'milestone', 'id', 'status'])

	const takeValue = (i, flag) => {
		const next = argv[i + 1]
		if (next === undefined || next.startsWith('-')) {
			errors.push(`Missing value for ${flag}.`)
			return { value: undefined, consumed: 0 }
		}
		return { value: next, consumed: 1 }
	}

	for (let i = 0; i < argv.length; i++) {
		const token = argv[i]
		if (token === '--') continue

		if (token === '--help' || token === '-h') {
			args.help = true
			continue
		}
		if (token === '--milestones') {
			args.milestones = true
			continue
		}
		if (token === '--active-only') {
			args.activeOnly = true
			continue
		}
		if (token === '--migrate') {
			args.migrate = true
			continue
		}
		if (token === '--dry-run') {
			args.dryRun = true
			continue
		}
		if (token === '--json') {
			args.json = true
			continue
		}
		if (token === '--archive') {
			args.archive = true
			continue
		}
		if (token === '--check-all') {
			args.checkAll = true
			continue
		}
		if (token === '--run-check') {
			args.runCheck = true
			continue
		}
		if (token === '--run-test') {
			args.runTest = true
			continue
		}

		const eqIdx = token.indexOf('=')
		const flag = eqIdx >= 0 ? token.slice(0, eqIdx) : token
		const inlineVal = eqIdx >= 0 ? token.slice(eqIdx + 1) : undefined

		const readFlagVal = () => {
			if (inlineVal !== undefined) return inlineVal
			const { value, consumed } = takeValue(i, flag)
			i += consumed
			return value
		}

		switch (flag) {
			case '--status':
			case '-s': {
				const v = readFlagVal()
				if (v !== undefined) args.status = v
				break
			}
			case '--priority':
			case '-p': {
				const v = readFlagVal()
				if (v !== undefined) args.priority = v
				break
			}
			case '--milestone':
			case '-m': {
				const v = readFlagVal()
				if (v !== undefined) args.milestone = v
				break
			}
			case '--component':
			case '-c': {
				const v = readFlagVal()
				if (v !== undefined) args.component = v
				break
			}
			case '--sort': {
				const v = readFlagVal()
				if (v !== undefined) {
					const normalized = v.trim().toLowerCase()
					if (!validSorts.has(normalized)) {
						errors.push(`Invalid --sort value "${v}". Expected one of: priority, milestone, id, status.`)
					} else {
						args.sort = normalized
					}
				}
				break
			}
			case '--id':
			case '-i': {
				const v = readFlagVal()
				if (v !== undefined) args.id = v
				break
			}
			case '--limit': {
				const v = readFlagVal()
				if (v !== undefined) {
					const num = Number.parseInt(v, 10)
					if (!Number.isFinite(num) || num < 1) {
						errors.push(`Invalid --limit value "${v}". Expected a positive integer.`)
					} else {
						args.limit = num
					}
				}
				break
			}
			case '--cwd': {
				const v = readFlagVal()
				if (v !== undefined) args.cwd = v
				break
			}
			case '--set-milestone': {
				const v = readFlagVal()
				if (v !== undefined) args.setMilestone = v
				break
			}
			case '--set-status': {
				const v = readFlagVal()
				if (v !== undefined) args.setStatus = v
				break
			}
			case '--notes': {
				const v = readFlagVal()
				if (v !== undefined) args.notes = v
				break
			}
			case '--check-criterion': {
				const v = readFlagVal()
				if (v !== undefined) args.checkCriterion.push(v)
				break
			}
			case '--uncheck-criterion': {
				const v = readFlagVal()
				if (v !== undefined) args.uncheckCriterion.push(v)
				break
			}
			default: {
				if (token.startsWith('-')) {
					errors.push(`Unknown option: ${token}`)
				} else if (!args.id && TASK_ID_RE.test(token)) {
					args.id = token
				} else {
					errors.push(`Unexpected argument: ${token}`)
				}
			}
		}
	}

	return { args, errors }
}

function compareMilestones(a, b) {
	const am = a?.trim() || 'unscoped'
	const bm = b?.trim() || 'unscoped'
	if (am === 'unscoped' && bm !== 'unscoped') return 1
	if (bm === 'unscoped' && am !== 'unscoped') return -1
	return am.localeCompare(bm, undefined, { numeric: true, sensitivity: 'base' })
}

function pad(text, width) {
	const s = String(text ?? '')
	if (s.length >= width) return s
	return s + ' '.repeat(width - s.length)
}

function padStart(text, width) {
	const s = String(text ?? '')
	if (s.length >= width) return s
	return ' '.repeat(width - s.length) + s
}

function truncate(text, maxWidth) {
	const s = String(text ?? '')
	if (!maxWidth || s.length <= maxWidth) return s
	return s.slice(0, Math.max(0, maxWidth - 1)) + '…'
}

function shortStatus(raw, normalizeTaskStatus) {
	const s = normalizeTaskStatus(raw) || String(raw || '')
	if (s === '[ ] TODO') return 'TODO'
	if (s === '[~] IN PROGRESS') return 'IN PROGRESS'
	if (s === 'PAUSED (Feature Freeze)') return 'PAUSED'
	if (s === '[x] CLOSED') return 'CLOSED'
	return s
}

function useAnsiColors(stdout) {
	if (process.env.NO_COLOR) return false
	return Boolean(stdout?.isTTY)
}

function colorize(text, code, enabled) {
	if (!enabled) return text
	return `\x1b[${code}m${text}\x1b[0m`
}

function renderTaskList(tasks, args, mod, color) {
	const { normalizeTaskStatus } = mod
	const statusLabel = args.status === 'default' ? 'TODO + IN PROGRESS' : args.status
	const headerParts = [`Tasks (${tasks.length})`, `status: ${statusLabel}`]
	if (args.priority) headerParts.push(`priority: ${args.priority}`)
	if (args.milestone) headerParts.push(`milestone: ${args.milestone}`)
	if (args.component) headerParts.push(`component: ${args.component}`)
	headerParts.push(`sort: ${args.sort}`)

	const lines = [colorize(headerParts.join(' | '), '1;36', color)]
	if (tasks.length === 0) {
		lines.push('No matching tasks found.')
		return lines.join('\n')
	}

	const rows = tasks.map(t => {
		const subtasks = Array.isArray(t.subtasks) ? t.subtasks : []
		const doneSub = subtasks.filter(s => normalizeTaskStatus(s.status) === '[x] CLOSED').length
		const subSuffix = subtasks.length > 0 ? ` [${doneSub}/${subtasks.length} subtasks]` : ''
		const parentSuffix = t.parentId ? ` (parent: ${t.parentId})` : ''
		return {
			id: t.parentId ? `↳ ${t.id}` : t.id,
			priority: t.priority || '-',
			status: shortStatus(t.status, normalizeTaskStatus),
			milestone: t.milestone?.trim() || 'unscoped',
			title: `${t.title}${subSuffix}${parentSuffix}`
		}
	})

	const idW = Math.max(2, ...rows.map(r => r.id.length))
	const prW = Math.max(8, ...rows.map(r => r.priority.length))
	const stW = Math.max(6, ...rows.map(r => r.status.length))
	const msW = Math.max(9, ...rows.map(r => r.milestone.length))

	const header = `${pad('ID', idW)}  ${pad('PRIORITY', prW)}  ${pad('STATUS', stW)}  ${pad('MILESTONE', msW)}  TITLE`
	const divider = `${'-'.repeat(idW)}  ${'-'.repeat(prW)}  ${'-'.repeat(stW)}  ${'-'.repeat(msW)}  -----`
	lines.push('', colorize(header, '1', color), colorize(divider, '2', color))

	for (const r of rows) {
		let prioStr = pad(r.priority, prW)
		if (color) {
			const lower = r.priority.toLowerCase()
			if (/\bp0\b|critical|urgent|blocker/.test(lower)) prioStr = colorize(prioStr, '31', true)
			else if (/\bp1\b|high/.test(lower)) prioStr = colorize(prioStr, '33', true)
			else if (/\bp3\b|low/.test(lower)) prioStr = colorize(prioStr, '2', true)
		}
		let stStr = pad(r.status, stW)
		if (color) {
			if (r.status === 'IN PROGRESS') stStr = colorize(stStr, '36', true)
			else if (r.status === 'PAUSED') stStr = colorize(stStr, '35', true)
			else if (r.status === 'CLOSED') stStr = colorize(stStr, '32', true)
		}
		lines.push(`${pad(r.id, idW)}  ${prioStr}  ${stStr}  ${pad(r.milestone, msW)}  ${truncate(r.title, 100)}`)
	}

	lines.push(
		'',
		colorize('Navigation & Actions:', '1', color),
		`  • Inspect task:    ${colorize('npm run tasks -- --id <ID>', '36', color)}`,
		`  • Milestones:      ${colorize('npm run tasks -- --milestones', '36', color)}`,
		`  • Filter tasks:    ${colorize('npm run tasks -- --status all --priority P1 --milestone <name>', '36', color)}`,
		`  • Archive one:     ${colorize('npm run tasks -- --id <ID> --archive', '36', color)}`,
		`  • Archive closed:  ${colorize('npm run tasks:archive', '36', color)} ${colorize('(preview: -- --dry-run)', '2', color)}`,
		`  • Full help:       ${colorize('npm run tasks -- --help', '36', color)}`
	)
	return lines.join('\n')
}

function renderMilestones(milestones, color) {
	const lines = [colorize(`Milestones (${milestones.length})`, '1;36', color)]
	if (milestones.length === 0) {
		lines.push('No milestones found.')
		return lines.join('\n')
	}

	const msW = Math.max(9, ...milestones.map(m => m.milestone.length))
	const header = `${pad('MILESTONE', msW)}  ${padStart('ACTIVE', 6)}  ${padStart('TODO', 4)}  ${padStart('WIP', 3)}  ${padStart('PAUSED', 6)}  ${padStart('CLOSED', 6)}  ${padStart('ARCHIVED', 8)}`
	const divider = `${'-'.repeat(msW)}  ------  ----  ---  ------  ------  --------`
	lines.push('', colorize(header, '1', color), colorize(divider, '2', color))

	for (const m of milestones) {
		lines.push(
			`${pad(m.milestone, msW)}  ${padStart(m.totalActive, 6)}  ${padStart(m.todo, 4)}  ${padStart(m.inProgress, 3)}  ${padStart(m.paused, 6)}  ${padStart(m.closed, 6)}  ${padStart(m.archived, 8)}`
		)
	}

	lines.push('', colorize('Tip: Run `npm run tasks -- --milestone <name>` to list tasks in a milestone.', '2', color))
	return lines.join('\n')
}

function renderTaskDetails(task, location, archivedMeta, color) {
	const checked = task.acceptanceCriteria.filter(c => c.checked).length
	const total = task.acceptanceCriteria.length
	const lines = [
		colorize(`${task.id}: ${task.title}`, '1;36', color),
		'',
		`  Location:   ${location} (${task.relPath})`,
		`  Status:     ${task.status}`,
		`  Priority:   ${task.priority || 'Unknown'}`,
		...(task.type ? [`  Type:       ${task.type}`] : []),
		`  Milestone:  ${task.milestone?.trim() || archivedMeta?.milestone || 'unscoped'}`,
		...(task.component ? [`  Component:  ${task.component}`] : []),
		...(task.parentId ? [`  Parent:     ${task.parentId}`] : []),
		...(task.created ? [`  Created:    ${task.created}`] : []),
		...(task.updated ? [`  Updated:    ${task.updated}`] : []),
		...(task.dependencies ? [`  Related:    ${task.dependencies}`] : []),
		'',
		colorize('Problem Statement', '1', color),
		task.problem || '(None)',
		'',
		colorize('Implementation Scope', '1', color),
		task.scope || '(None)',
		'',
		colorize(`Acceptance Criteria (${checked}/${total})`, '1', color)
	]

	if (total === 0) {
		lines.push('  (No acceptance criteria defined.)')
	} else {
		for (const c of task.acceptanceCriteria) {
			lines.push(`  - [${c.checked ? 'x' : ' '}] [${c.index}] ${c.text}`)
		}
	}

	if (task.subtasks && task.subtasks.length > 0) {
		const doneSub = task.subtasks.filter(s => s.status === '[x] CLOSED' || String(s.status).includes('CLOSED')).length
		lines.push('', colorize(`Subtasks (${doneSub}/${task.subtasks.length})`, '1', color))
		for (const s of task.subtasks) {
			lines.push(`  - [${s.id}] ${s.status} — ${s.title}`)
		}
	}

	if (task.notes) {
		lines.push('', colorize('Notes', '1', color), task.notes)
	}

	return lines.join('\n')
}

function parseCriterionRef(raw, checked) {
	const trimmed = String(raw).trim()
	if (/^\d+$/.test(trimmed)) {
		return { index: Number.parseInt(trimmed, 10), checked }
	}
	return { match: trimmed, checked }
}

function extractResultText(result) {
	if (!result || !Array.isArray(result.content)) return ''
	return result.content.map(c => c?.text || '').filter(Boolean).join('\n')
}

export async function runTasksCli(argv, options = {}) {
	const stdout = options.stdout || process.stdout
	const stderr = options.stderr || process.stderr
	const writeOut = (msg) => stdout.write(`${msg}\n`)
	const writeErr = (msg) => stderr.write(`${msg}\n`)
	const color = useAnsiColors(stdout)

	const { args, errors } = parseCliArgs(argv)
	if (args.help) {
		writeOut(formatHelpText())
		return 0
	}
	if (errors.length > 0) {
		for (const err of errors) writeErr(`Error: ${err}`)
		writeErr('Run with --help for usage information.')
		return 1
	}

	const root = resolve(args.cwd || options.cwd || process.cwd())
	const mod = options.workflowModule || (await loadWorkflowModule())
	const {
		loadNormalizedActiveTasks,
		loadArchiveEntries,
		summarizeMilestones,
		matchesStatusFilter,
		matchesPriorityFilter,
		getPriorityRank,
		extractIdParts,
		parseTaskMarkdown,
		normalizeTaskStatus,
		migrateActiveTasks,
		handleWorkflowTask
	} = mod

	// 0a. Idempotent migration / doctor mode
	if (args.migrate) {
		const result = migrateActiveTasks(root, { dryRun: args.dryRun })
		if (args.json) {
			writeOut(JSON.stringify(result, null, 2))
		} else if (result.changes.length === 0) {
			writeOut(`All ${result.scanned} active task(s) are already up to date.`)
		} else {
			const prefix = result.dryRun ? '[dry-run] Would update' : 'Updated'
			writeOut(`${prefix} ${result.updated} of ${result.scanned} active task(s):`)
			for (const c of result.changes) {
				const parts = []
				if (c.addedParentId) parts.push(`parentId -> ${c.addedParentId}`)
				if (c.updatedSubtasks) parts.push(`## Subtasks (${c.subtaskCount})`)
				writeOut(`  - ${c.id}: ${parts.join(', ')}`)
			}
		}
		return 0
	}

	const hasMutation =
		args.archive ||
		args.setMilestone !== undefined ||
		args.setStatus !== undefined ||
		args.notes !== undefined ||
		args.checkCriterion.length > 0 ||
		args.uncheckCriterion.length > 0 ||
		args.checkAll

	// 0. Task mutation commands (delegated directly to handleWorkflowTask)
	if (hasMutation) {
		if (!args.id) {
			writeErr('Error: Mutation flags require a task ID (--id <ID> or positional <ID>).')
			return 1
		}
		if (typeof handleWorkflowTask !== 'function') {
			writeErr('Error: handleWorkflowTask is not exported from @katlux/mcp-workflow.')
			return 1
		}

		const criteriaUpdates = [
			...args.checkCriterion.map(ref => parseCriterionRef(ref, true)),
			...args.uncheckCriterion.map(ref => parseCriterionRef(ref, false))
		]

		if (args.checkAll) {
			const target = extractIdParts(args.id).id.toUpperCase()
			const activeTasks = loadNormalizedActiveTasks(root)
			const found = activeTasks.find(t => t.id.toUpperCase() === target)
			if (!found) {
				writeErr(`Task "${args.id}" was not found in todo/tasks/.`)
				return 1
			}
			for (const c of found.acceptanceCriteria) {
				if (!c.checked) {
					criteriaUpdates.push({ index: c.index, checked: true })
				}
			}
		}

		const hasUpdate =
			args.setMilestone !== undefined ||
			args.setStatus !== undefined ||
			args.notes !== undefined ||
			criteriaUpdates.length > 0

		const execOpts = { allowExec: Boolean(args.runCheck || args.runTest || options.allowExec) }
		const outputs = []

		if (hasUpdate) {
			const statusAlias = args.setStatus !== undefined
				? args.setStatus.trim().replace(/^in[-_]progress$/i, 'in progress')
				: undefined
			const normalizedStatus = statusAlias !== undefined
				? (normalizeTaskStatus(statusAlias) || args.setStatus)
				: undefined
			const res = await handleWorkflowTask(
				{
					action: 'update',
					id: args.id,
					...(args.setMilestone !== undefined ? { milestone: args.setMilestone } : {}),
					...(normalizedStatus !== undefined ? { status: normalizedStatus } : {}),
					...(args.notes !== undefined ? { notes: args.notes } : {}),
					...(criteriaUpdates.length > 0 ? { criteriaUpdates } : {}),
					...(args.runCheck ? { runCheck: true } : {}),
					...(args.runTest ? { runTest: true } : {})
				},
				root,
				execOpts
			)
			const text = extractResultText(res)
			if (res.isError) {
				writeErr(text || 'Task update failed.')
				return 1
			}
			outputs.push({ action: 'update', text })
		}

		if (args.archive) {
			let archiveMilestone = args.setMilestone || args.milestone
			if (!archiveMilestone) {
				const target = extractIdParts(args.id).id.toUpperCase()
				const activeTasks = loadNormalizedActiveTasks(root)
				archiveMilestone = activeTasks.find(t => t.id.toUpperCase() === target)?.milestone?.trim()
			}
			const res = await handleWorkflowTask(
				{
					action: 'archive',
					id: args.id,
					...(archiveMilestone ? { milestone: archiveMilestone } : {}),
					...(args.runCheck ? { runCheck: true } : {}),
					...(args.runTest ? { runTest: true } : {})
				},
				root,
				execOpts
			)
			const text = extractResultText(res)
			if (res.isError) {
				writeErr(text || 'Task archive failed.')
				return 1
			}
			outputs.push({ action: 'archive', text })
		}

		if (args.json) {
			writeOut(JSON.stringify({ id: args.id, ok: true, results: outputs }, null, 2))
		} else {
			for (const o of outputs) {
				writeOut(o.text)
			}
		}
		return 0
	}

	// 1. Task detail view
	if (args.id) {
		const target = extractIdParts(args.id).id.toUpperCase()
		const activeTasks = loadNormalizedActiveTasks(root)
		const foundActive = activeTasks.find(t => t.id.toUpperCase() === target)
		if (foundActive) {
			if (args.json) {
				writeOut(JSON.stringify({ location: 'active', ...foundActive }, null, 2))
			} else {
				writeOut(renderTaskDetails(foundActive, 'Active', null, color))
			}
			return 0
		}

		const archivedEntries = loadArchiveEntries(root)
		const foundArchived = archivedEntries.find(a => a.id.toUpperCase() === target)
		if (foundArchived) {
			const abs = resolve(root, foundArchived.relPath)
			const raw = readFileSync(abs, 'utf-8')
			const parsed = parseTaskMarkdown(raw, abs, foundArchived.relPath)
			if (args.json) {
				writeOut(JSON.stringify({ location: 'archived', archiveMilestone: foundArchived.milestone, ...parsed }, null, 2))
			} else {
				writeOut(renderTaskDetails(parsed, 'Archived', foundArchived, color))
			}
			return 0
		}

		writeErr(`Task "${args.id}" was not found in todo/tasks/ or todo/archive/.`)
		return 1
	}

	// 2. Milestones view
	if (args.milestones) {
		let milestones = summarizeMilestones(root)
		if (args.activeOnly) {
			milestones = milestones.filter(m => m.totalActive > 0)
		}
		if (args.milestone) {
			const needle = args.milestone.trim().toLowerCase()
			const target = needle === 'none' ? 'unscoped' : needle
			milestones = milestones.filter(m => m.milestone.toLowerCase().includes(target))
		}
		if (args.limit) {
			milestones = milestones.slice(0, args.limit)
		}

		if (args.json) {
			writeOut(JSON.stringify({ milestones }, null, 2))
		} else {
			writeOut(renderMilestones(milestones, color))
		}
		return 0
	}

	// 3. Task list view (default: TODO + IN PROGRESS)
	let tasks = loadNormalizedActiveTasks(root)
	tasks = tasks.filter(t => matchesStatusFilter(t.status, args.status))

	if (args.priority) {
		tasks = tasks.filter(t => matchesPriorityFilter(t.priority, args.priority))
	}
	if (args.milestone) {
		const needle = args.milestone.trim().toLowerCase()
		if (needle === 'unscoped' || needle === 'none') {
			tasks = tasks.filter(t => !t.milestone?.trim())
		} else {
			tasks = tasks.filter(t => (t.milestone || '').toLowerCase().includes(needle))
		}
	}
	if (args.component) {
		const needle = args.component.trim().toLowerCase()
		tasks = tasks.filter(t => (t.component || '').toLowerCase().includes(needle))
	}

	tasks.sort((a, b) => {
		if (args.sort === 'priority') {
			const pr = getPriorityRank(a.priority) - getPriorityRank(b.priority)
			if (pr !== 0) return pr
			const ms = compareMilestones(a.milestone, b.milestone)
			if (ms !== 0) return ms
		} else if (args.sort === 'milestone') {
			const ms = compareMilestones(a.milestone, b.milestone)
			if (ms !== 0) return ms
			const pr = getPriorityRank(a.priority) - getPriorityRank(b.priority)
			if (pr !== 0) return pr
		} else if (args.sort === 'status') {
			const st = String(a.status).localeCompare(String(b.status))
			if (st !== 0) return st
			const pr = getPriorityRank(a.priority) - getPriorityRank(b.priority)
			if (pr !== 0) return pr
		}
		return a.numericId - b.numericId || a.id.localeCompare(b.id)
	})

	if (args.limit) {
		tasks = tasks.slice(0, args.limit)
	}

	if (args.json) {
		writeOut(
			JSON.stringify(
				{
					count: tasks.length,
					filters: {
						status: args.status,
						priority: args.priority || null,
						milestone: args.milestone || null,
						component: args.component || null,
						sort: args.sort
					},
					tasks: tasks.map(t => ({
						id: t.id,
						title: t.title,
						status: normalizeTaskStatus(t.status) || t.status,
						priority: t.priority,
						milestone: t.milestone?.trim() || 'unscoped',
						component: t.component || null,
						parentId: t.parentId || null,
						subtasks: t.subtasks || [],
						relPath: t.relPath
					}))
				},
				null,
				2
			)
		)
	} else {
		writeOut(renderTaskList(tasks, args, mod, color))
	}
	return 0
}

const isDirectExecution = () => {
	if (!process.argv[1]) return false
	try {
		return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
	} catch {
		return false
	}
}

if (isDirectExecution()) {
	runTasksCli(process.argv.slice(2))
		.then(code => {
			if (code !== 0) process.exit(code)
		})
		.catch(err => {
			process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`)
			process.exit(1)
		})
}
