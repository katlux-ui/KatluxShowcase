import { resolve } from 'node:path'
import { z } from 'zod'
import {
	WorkspaceFS,
	assertSafeWorkspace,
	isDescendantOf,
	wrapUntrustedWorkspaceContent,
	type IMcpHostContext,
	type IMcpToolResult
} from '@katlux/mcp-core'
import {
	getTodoPaths,
	loadActiveTasks,
	loadArchiveEntries,
	parseTodoIndexRows,
	syncTodoIndex
} from '../indexManager.js'
import { extractIdParts, normalizeTaskStatus, parseTaskMarkdown, serializeCanonicalTask } from '../parser.js'
import type { IDoctorIssue, IDoctorReport, IParsedTask, IWorkflowInspectArgs } from '../types.js'

export interface IMilestoneSummary {
	milestone: string
	totalActive: number
	todo: number
	inProgress: number
	paused: number
	closed: number
	archived: number
}

const WorkflowInspectSchema = z.object({
	cwd: z.string().optional(),
	action: z.enum(['list', 'get', 'archive', 'doctor', 'milestones']),
	id: z.string().optional(),
	status: z.string().optional(),
	priority: z.string().optional(),
	type: z.string().optional(),
	milestone: z.string().optional(),
	relatedTask: z.string().optional(),
	component: z.string().optional(),
	createdAfter: z.string().optional(),
	createdBefore: z.string().optional(),
	closedAfter: z.string().optional(),
	closedBefore: z.string().optional(),
	minTokens: z.number().min(0).optional(),
	maxTokens: z.number().min(0).optional(),
	sortBy: z.enum(['id', 'priority', 'status', 'milestone']).optional(),
	limit: z.number().int().min(1).max(500).optional(),
	repair: z.boolean().optional()
})

export function getPriorityRank(priority?: string): number {
	const p = (priority || '').toLowerCase()
	if (/\bp0\b/.test(p) || p.includes('critical') || p.includes('urgent') || p.includes('blocker')) return 0
	if (/\bp1\b/.test(p) || p.includes('high')) return 1
	if (/\bp2\b/.test(p) || p.includes('medium')) return 2
	if (/\bp3\b/.test(p) || p.includes('low')) return 3
	return 4
}

export function matchesPriorityFilter(taskPriority: string, filterRaw: string): boolean {
	const tp = (taskPriority || '').toLowerCase()
	const tokens = filterRaw
		.split(',')
		.map(s => s.trim().toLowerCase())
		.filter(Boolean)
	if (tokens.length === 0) return true
	return tokens.some(fp => {
		if (tp.includes(fp)) return true
		const filterRank = getPriorityRank(fp)
		return filterRank < 4 && getPriorityRank(tp) === filterRank
	})
}

export function matchesStatusFilter(taskStatus: string, filterRaw: string): boolean {
	const tokens = filterRaw
		.split(',')
		.map(s => s.trim().toLowerCase())
		.filter(Boolean)
	if (tokens.length === 0) return true

	const normalized = normalizeTaskStatus(taskStatus) || taskStatus
	const normalizedLower = normalized.toLowerCase()
	const rawLower = String(taskStatus).toLowerCase()

	return tokens.some(token => {
		if (token === 'all' || token === '*') return true
		if (token === 'open' || token === 'active') return normalized !== '[x] CLOSED'
		if (token === 'default') return normalized === '[ ] TODO' || normalized === '[~] IN PROGRESS'
		const targetStatus = normalizeTaskStatus(token)
		if (targetStatus) return normalizedLower === targetStatus.toLowerCase()
		return normalizedLower.includes(token) || rawLower.includes(token)
	})
}

export function loadNormalizedActiveTasks(root: string): IParsedTask[] {
	const wfs = new WorkspaceFS(root)
	const { indexPath } = getTodoPaths(root)
	let tasks = loadActiveTasks(root)
	if (wfs.exists(indexPath)) {
		const indexRows = parseTodoIndexRows(wfs.readFile(indexPath, 'utf-8'))
		const rowById = new Map(indexRows.map(r => [r.id.toUpperCase(), r]))
		tasks = tasks.map(t => {
			const row = rowById.get(t.id.toUpperCase())
			if (row && normalizeTaskStatus(t.status) === '[ ] TODO' && normalizeTaskStatus(row.status) === 'PAUSED (Feature Freeze)') {
				return { ...t, status: 'PAUSED (Feature Freeze)' }
			}
			return t
		})
	}
	return tasks
}

export function summarizeMilestones(root: string): IMilestoneSummary[] {
	const activeTasks = loadNormalizedActiveTasks(root)
	const archiveEntries = loadArchiveEntries(root)
	const byMilestone = new Map<string, IMilestoneSummary>()

	const getOrCreate = (rawMilestone?: string): IMilestoneSummary => {
		const key = rawMilestone?.trim() || 'unscoped'
		let entry = byMilestone.get(key)
		if (!entry) {
			entry = {
				milestone: key,
				totalActive: 0,
				todo: 0,
				inProgress: 0,
				paused: 0,
				closed: 0,
				archived: 0
			}
			byMilestone.set(key, entry)
		}
		return entry
	}

	for (const task of activeTasks) {
		const entry = getOrCreate(task.milestone)
		entry.totalActive++
		const status = normalizeTaskStatus(task.status)
		if (status === '[~] IN PROGRESS') entry.inProgress++
		else if (status === 'PAUSED (Feature Freeze)') entry.paused++
		else if (status === '[x] CLOSED') entry.closed++
		else entry.todo++
	}

	for (const archived of archiveEntries) {
		const entry = getOrCreate(archived.milestone)
		entry.archived++
	}

	return Array.from(byMilestone.values()).sort((a, b) => {
		if (a.milestone === 'unscoped' && b.milestone !== 'unscoped') return 1
		if (b.milestone === 'unscoped' && a.milestone !== 'unscoped') return -1
		return a.milestone.localeCompare(b.milestone, undefined, { numeric: true, sensitivity: 'base' })
	})
}

function errorResult(message: string): IMcpToolResult {
	return {
		isError: true,
		content: [{ type: 'text', text: message }]
	}
}

function untrustedTextResult(text: string): IMcpToolResult {
	return {
		content: [
			{
				type: 'text',
				text: wrapUntrustedWorkspaceContent(text),
				annotations: { audience: ['assistant'] },
				_meta: { untrustedWorkspaceContent: true, contentOrigin: 'workspace' }
			}
		]
	}
}

export async function handleWorkflowInspect(
	rawArgs: IWorkflowInspectArgs,
	defaultCwd?: string,
	_hostCtx?: IMcpHostContext
): Promise<IMcpToolResult> {
	const parsed = WorkflowInspectSchema.safeParse(rawArgs)
	if (!parsed.success) {
		return errorResult(`Schema validation error: ${parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
	}

	const args = parsed.data
	let root: string
	let wfs: WorkspaceFS
	try {
		root = assertSafeWorkspace(args.cwd || defaultCwd)
		wfs = new WorkspaceFS(root)
	} catch (error) {
		return errorResult(`Workspace security error: ${error instanceof Error ? error.message : String(error)}`)
	}

	const { todoDir, indexPath } = getTodoPaths(root)

	if (args.action === 'list') {
		let tasks = loadNormalizedActiveTasks(root)

		if (args.status) {
			tasks = tasks.filter(t => matchesStatusFilter(t.status, args.status!))
		}
		if (args.priority) {
			tasks = tasks.filter(t => matchesPriorityFilter(t.priority, args.priority!))
		}
		if (args.milestone) {
			const m = args.milestone.trim().toLowerCase()
			tasks = tasks.filter(t => (t.milestone || '').toLowerCase().includes(m))
		}
		if (args.relatedTask) {
			const relNeedle = args.relatedTask.trim().toLowerCase().replace(/^\[|\]$/g, '')
			tasks = tasks.filter(t => (t.dependencies || '').toLowerCase().includes(relNeedle))
		}
		if (args.component) {
			const compNeedle = args.component.trim().toLowerCase()
			tasks = tasks.filter(t => (t.component || '').toLowerCase().includes(compNeedle))
		}
		if (args.type) {
			const ty = args.type.trim().toLowerCase()
			tasks = tasks.filter(t => (t.type || '').toLowerCase().includes(ty))
		}
		if (args.createdAfter) {
			const afterMs = Date.parse(args.createdAfter)
			if (!Number.isNaN(afterMs)) {
				tasks = tasks.filter(t => {
					const ts = Date.parse(t.createdAt || t.created)
					return !Number.isNaN(ts) && ts >= afterMs
				})
			}
		}
		if (args.createdBefore) {
			const beforeMs = Date.parse(args.createdBefore)
			if (!Number.isNaN(beforeMs)) {
				tasks = tasks.filter(t => {
					const ts = Date.parse(t.createdAt || t.created)
					return !Number.isNaN(ts) && ts <= beforeMs
				})
			}
		}
		if (args.closedAfter) {
			const afterMs = Date.parse(args.closedAfter)
			if (!Number.isNaN(afterMs)) {
				tasks = tasks.filter(t => {
					if (!t.closedAt) return false
					const ts = Date.parse(t.closedAt)
					return !Number.isNaN(ts) && ts >= afterMs
				})
			}
		}
		if (args.closedBefore) {
			const beforeMs = Date.parse(args.closedBefore)
			if (!Number.isNaN(beforeMs)) {
				tasks = tasks.filter(t => {
					if (!t.closedAt) return false
					const ts = Date.parse(t.closedAt)
					return !Number.isNaN(ts) && ts <= beforeMs
				})
			}
		}
		if (args.minTokens !== undefined) {
			tasks = tasks.filter(t => t.tokensSpent !== undefined && t.tokensSpent >= args.minTokens!)
		}
		if (args.maxTokens !== undefined) {
			tasks = tasks.filter(t => t.tokensSpent !== undefined && t.tokensSpent <= args.maxTokens!)
		}

		const sortBy = args.sortBy || 'id'
		tasks.sort((a, b) => {
			if (sortBy === 'priority') {
				const diff = getPriorityRank(a.priority) - getPriorityRank(b.priority)
				if (diff !== 0) return diff
			} else if (sortBy === 'status') {
				const diff = String(a.status).localeCompare(String(b.status))
				if (diff !== 0) return diff
			} else if (sortBy === 'milestone') {
				const diff = String(a.milestone || 'zzz').localeCompare(String(b.milestone || 'zzz'))
				if (diff !== 0) return diff
			}
			return a.numericId - b.numericId || a.id.localeCompare(b.id)
		})
		if (args.limit) tasks = tasks.slice(0, args.limit)

		const lines = [
			`Active Tasks (${tasks.length}):`,
			...(tasks.length > 0
				? tasks.map(t => `- ${t.id}: ${t.title}`)
				: ['- _No matching tasks in `todo/tasks/`._']),
			`Hint: Call katlux_workflow_inspect({ action: "get", id: "<ID>" }) for full task details.`
		]

		return untrustedTextResult(lines.join('\n'))
	}

	if (args.action === 'get') {
		if (!args.id) return errorResult('Validation error: "id" is required for action="get".')
		const target = extractIdParts(args.id).id.toUpperCase()
		const active = loadActiveTasks(root)
		const foundActive = active.find(t => t.id.toUpperCase() === target)
		if (foundActive) {
			const checked = foundActive.acceptanceCriteria.filter(c => c.checked).length
			const criteriaLines = foundActive.acceptanceCriteria.map(
				c => `- [${c.checked ? 'x' : ' '}] [${c.index}] ${c.text}`
			)
			const lines = [
				`## ${foundActive.id}: ${foundActive.title}`,
				'',
				`- **Location**: Active (\`${foundActive.relPath}\`)`,
				`- **Priority**: ${foundActive.priority}`,
				...(foundActive.type ? [`- **Type**: ${foundActive.type}`] : []),
				`- **Status**: \`${foundActive.status}\``,
				...(foundActive.milestone ? [`- **Target Milestone**: \`${foundActive.milestone}\``] : []),
				...(foundActive.component ? [`- **Component / Package**: ${foundActive.component}`] : []),
				`- **Created**: ${foundActive.created}`,
				...(foundActive.updated ? [`- **Updated**: ${foundActive.updated}`] : []),
				...(foundActive.dependencies ? [`- **Related Tasks / Dependencies**: ${foundActive.dependencies}`] : []),
				`- **Legacy Format**: ${foundActive.legacyFormat ? `yes (${foundActive.formatIssues.join('; ')})` : 'no'}`,
				'',
				'### Problem Statement',
				foundActive.problem || '_None_',
				'',
				'### Implementation Scope',
				foundActive.scope || '_None_',
				'',
				`### Acceptance Criteria (${checked}/${foundActive.acceptanceCriteria.length})`,
				...(criteriaLines.length > 0 ? criteriaLines : ['_No acceptance criteria defined._'])
			]
			return untrustedTextResult(lines.join('\n'))
		}

		const archived = loadArchiveEntries(root)
		const foundArchived = archived.find(a => a.id.toUpperCase() === target)
		if (foundArchived) {
			const abs = resolve(root, foundArchived.relPath)
			const raw = wfs.readFile(abs, 'utf-8')
			const parsedArchive = parseTaskMarkdown(raw, abs, foundArchived.relPath)
			const lines = [
				`## ${foundArchived.id}: ${foundArchived.title}${foundArchived.legacyFormat ? ' `[legacy format]`' : ''}`,
				'',
				`- **Location**: Archived (\`${foundArchived.relPath}\`, milestone \`${foundArchived.milestone}\`)`,
				`- **Status**: \`${foundArchived.status}\``,
				`- **Priority**: ${foundArchived.priority || 'Unknown'}`,
				`- **Criteria**: ${foundArchived.checkedCount}/${foundArchived.totalCount}`,
				...(foundArchived.formatIssues.length > 0 ? [`- **Format Notes**: ${foundArchived.formatIssues.join('; ')}`] : []),
				'',
				'### Problem Statement',
				parsedArchive.problem || '_None_'
			]
			return untrustedTextResult(lines.join('\n'))
		}

		return errorResult(`Task "${args.id}" was not found in todo/tasks/ or todo/archive/.`)
	}

	if (args.action === 'milestones') {
		let milestones = summarizeMilestones(root)
		if (args.milestone) {
			const m = args.milestone.trim().toLowerCase()
			milestones = milestones.filter(entry => entry.milestone.toLowerCase().includes(m))
		}
		if (args.limit) milestones = milestones.slice(0, args.limit)

		const lines = [
			`## Milestones (${milestones.length})`,
			'',
			'| Milestone | Active | TODO | In Progress | Paused | Closed | Archived |',
			'| :--- | ---: | ---: | ---: | ---: | ---: | ---: |',
			...(milestones.length > 0
				? milestones.map(
						m => `| \`${m.milestone}\` | ${m.totalActive} | ${m.todo} | ${m.inProgress} | ${m.paused} | ${m.closed} | ${m.archived} |`
					)
				: ['| _No milestones found._ | 0 | 0 | 0 | 0 | 0 | 0 |']),
			'',
			'Hint: Call katlux_workflow_inspect({ action: "list", milestone: "<name>", sortBy: "priority" }) to inspect tasks in a milestone.'
		]
		return untrustedTextResult(lines.join('\n'))
	}

	if (args.action === 'archive') {
		let entries = loadArchiveEntries(root)
		if (args.milestone) {
			const m = args.milestone.trim().toLowerCase()
			entries = entries.filter(e => e.milestone.toLowerCase() === m)
		}
		entries.sort((a, b) => b.numericId - a.numericId || a.id.localeCompare(b.id))
		if (args.limit) entries = entries.slice(0, args.limit)

		const legacyCount = entries.filter(e => e.legacyFormat).length
		const lines = [
			`## Archived Tasks (${entries.length} indexed, ${legacyCount} legacy format)`,
			'',
			'| ID | Milestone | Title | Status | Format | File |',
			'| :--- | :--- | :--- | :--- | :--- | :--- |',
			...entries.map(e => {
				const tag = e.legacyFormat ? '`[legacy format]`' : 'canonical'
				return `| ${e.id} | ${e.milestone} | ${e.title} | ${e.status} | ${tag} | \`${e.relPath}\` |`
			})
		]
		if (entries.length === 0) {
			lines.push('| - | - | _No archived task files found under `todo/archive/`._ | - | - | - |')
		}
		return untrustedTextResult(lines.join('\n'))
	}

	// action === 'doctor'
	const repair = Boolean(args.repair)
	const issues: IDoctorIssue[] = []
	let repairedCount = 0

	const activeTasks = loadActiveTasks(root)
	const archiveEntries = loadArchiveEntries(root)

	// 1. Check active tasks for schema, header, status, missing section & stale file references
	for (const task of activeTasks) {
		let needsRewrite = false
		const nextTask = { ...task }

		if (!task.statusIsCanonical) {
			const mapped = normalizeTaskStatus(task.status)
			const issue: IDoctorIssue = {
				severity: 'error',
				code: 'INVALID_STATUS',
				taskId: task.id,
				file: task.relPath,
				message: `Non-canonical status "${task.status}"${mapped ? ` (can normalize to "${mapped}")` : ''}.`,
				repaired: false
			}
			if (repair) {
				nextTask.status = mapped || '[ ] TODO'
				nextTask.statusIsCanonical = true
				needsRewrite = true
				issue.repaired = true
				repairedCount++
			}
			issues.push(issue)
		}

		const headerIssues = task.formatIssues.filter(
			msg =>
				msg.includes('metadata table') ||
				msg.includes('top-level #') ||
				msg.includes('Missing **Status:**') ||
				msg.includes('should be "##')
		)
		if (headerIssues.length > 0) {
			const issue: IDoctorIssue = {
				severity: 'warning',
				code: 'LEGACY_HEADER',
				taskId: task.id,
				file: task.relPath,
				message: headerIssues.join('; '),
				repaired: false
			}
			if (repair) {
				needsRewrite = true
				issue.repaired = true
				repairedCount++
			}
			issues.push(issue)
		}

		const missingSectionIssues = task.formatIssues.filter(msg => msg.startsWith('Missing "##'))
		if (missingSectionIssues.length > 0) {
			const issue: IDoctorIssue = {
				severity: 'warning',
				code: 'MISSING_SECTION',
				taskId: task.id,
				file: task.relPath,
				message: missingSectionIssues.join('; '),
				repaired: false
			}
			if (repair) {
				needsRewrite = true
				issue.repaired = true
				repairedCount++
			}
			issues.push(issue)
		}

		if (needsRewrite && repair) {
			wfs.writeFile(task.filePath, serializeCanonicalTask(nextTask), 'utf-8')
		}

		// Stale codebase file reference audit
		for (const refPath of task.backtickPaths) {
			if (refPath.includes('*') || refPath.includes('<') || refPath.includes('{')) continue
			const absRef = resolve(root, refPath)
			if (!isDescendantOf(root, absRef)) continue
			let refExists = false
			try {
				refExists = wfs.exists(absRef)
			} catch {
				refExists = true
			}
			if (!refExists) {
				issues.push({
					severity: 'warning',
					code: 'STALE_FILE_REF',
					taskId: task.id,
					file: task.relPath,
					message: `Referenced path \`${refPath}\` does not exist in workspace.`
				})
			}
		}
	}

	// 2. Duplicate ID detection across active + archive
	const seenActiveIds = new Map<string, string[]>()
	for (const t of activeTasks) {
		const list = seenActiveIds.get(t.id) || []
		list.push(t.relPath)
		seenActiveIds.set(t.id, list)
	}
	const archiveIdSet = new Map<string, string>()
	for (const a of archiveEntries) {
		if (!archiveIdSet.has(a.id)) archiveIdSet.set(a.id, a.relPath)
	}
	for (const [id, paths] of seenActiveIds.entries()) {
		if (paths.length > 1) {
			issues.push({
				severity: 'error',
				code: 'DUPLICATE_ID',
				taskId: id,
				file: paths.join(', '),
				message: `Duplicate active task ID "${id}" across ${paths.length} files.`
			})
		}
		if (archiveIdSet.has(id)) {
			issues.push({
				severity: 'error',
				code: 'DUPLICATE_ID',
				taskId: id,
				file: paths[0],
				message: `Active task ID "${id}" collides with archived task \`${archiveIdSet.get(id)}\`.`
			})
		}
	}

	// 3. Index synchronization audit (todo/INDEX.md)
	const reloadedActive = repair ? loadActiveTasks(root) : activeTasks
	let indexNeedsSync = false
	if (!wfs.exists(indexPath)) {
		const issue: IDoctorIssue = {
			severity: 'error',
			code: 'INDEX_MISSING_TASK',
			file: 'todo/INDEX.md',
			message: 'todo/INDEX.md does not exist.',
			repaired: false
		}
		if (repair) {
			indexNeedsSync = true
			issue.repaired = true
			repairedCount++
		}
		issues.push(issue)
	} else {
		const indexRows = parseTodoIndexRows(wfs.readFile(indexPath, 'utf-8'))
		const activeById = new Map(reloadedActive.map(t => [t.id.toUpperCase(), t]))
		const indexedIds = new Set<string>()

		for (const row of indexRows) {
			const upperId = row.id.toUpperCase()
			indexedIds.add(upperId)
			const resolvedLink = row.linkPath ? resolve(todoDir, row.linkPath) : ''
			const matchingTask = activeById.get(upperId)
			let linkExists = false
			if (row.linkPath) {
				try {
					linkExists = wfs.exists(resolvedLink)
				} catch {
					linkExists = false
				}
			}

			if (!matchingTask || (row.linkPath && !linkExists)) {
				const issue: IDoctorIssue = {
					severity: 'error',
					code: 'INDEX_STALE_PATH',
					taskId: row.id,
					file: 'todo/INDEX.md',
					message: `Index row "${row.id}" points to missing or archived file "${row.linkPath || '(no link)'}" at line ${row.rawLine}.`,
					repaired: false
				}
				if (repair) {
					indexNeedsSync = true
					issue.repaired = true
					repairedCount++
				}
				issues.push(issue)
				continue
			}

			const cleanRowStatus = normalizeTaskStatus(row.status.replace(/\*\*/g, ''))
			const cleanTaskStatus = normalizeTaskStatus(matchingTask.status)
			if ((row.status && cleanRowStatus !== cleanTaskStatus) || (row.priority && row.priority !== matchingTask.priority)) {
				const issue: IDoctorIssue = {
					severity: 'warning',
					code: 'INDEX_METADATA_MISMATCH',
					taskId: row.id,
					file: 'todo/INDEX.md',
					message: `Index row "${row.id}" metadata (${row.priority} / ${row.status}) differs from task file (${matchingTask.priority} / ${matchingTask.status}).`,
					repaired: false
				}
				if (repair) {
					indexNeedsSync = true
					issue.repaired = true
					repairedCount++
				}
				issues.push(issue)
			}
		}

		for (const t of reloadedActive) {
			if (!indexedIds.has(t.id.toUpperCase())) {
				const issue: IDoctorIssue = {
					severity: 'error',
					code: 'INDEX_MISSING_TASK',
					taskId: t.id,
					file: t.relPath,
					message: `Active task "${t.id}" is missing from todo/INDEX.md.`,
					repaired: false
				}
				if (repair) {
					indexNeedsSync = true
					issue.repaired = true
					repairedCount++
				}
				issues.push(issue)
			}
		}
	}

	if (repair && indexNeedsSync) {
		syncTodoIndex(root, reloadedActive)
	}

	// 4. Shared index test & BDD diagnostics (zero file re-parsing via IWorkspaceIndex.testSummary)
	if (_hostCtx?.getWorkspaceIndex) {
		try {
			const wsIndex = await _hostCtx.getWorkspaceIndex(root)
			const testSummary = wsIndex.testSummary
			if (testSummary) {
				for (const unmatched of testSummary.unmatchedBddSteps) {
					issues.push({
						severity: 'warning',
						code: 'UNMATCHED_BDD_STEP',
						file: `${unmatched.featureFile}:${unmatched.line}`,
						message: `Unmatched BDD step in Scenario "${unmatched.scenarioTitle}": ${unmatched.keyword} "${unmatched.text}".`
					})
				}

				if (testSummary.totalTestFiles > 0 && testSummary.untestedSourceFiles.length > 0) {
					const untestedSet = new Set(testSummary.untestedSourceFiles)
					for (const task of reloadedActive) {
						if (normalizeTaskStatus(task.status) === '[x] CLOSED') continue
						for (const refPath of task.backtickPaths) {
							const normRef = refPath.replace(/\\/g, '/').replace(/^\.\//, '')
							if (untestedSet.has(normRef)) {
								issues.push({
									severity: 'warning',
									code: 'UNTESTED_TASK_FILE',
									taskId: task.id,
									file: normRef,
									message: `Source file \`${normRef}\` referenced by ${task.id} has 0 linked test files.`
								})
							}
						}
					}
				}
			}
		} catch {
			// Best-effort index enrichment; never block core todo doctor checks
		}
	}

	const report: IDoctorReport = {
		healthy: issues.length === 0,
		checkedActiveTasks: activeTasks.length,
		checkedArchiveFiles: archiveEntries.length,
		issues,
		repairedCount
	}

	const lines = [
		`## Workflow Doctor Report (${report.healthy ? 'Healthy' : `${report.issues.length} issue(s) found`})`,
		'',
		`- **Active Tasks Scanned**: ${report.checkedActiveTasks}`,
		`- **Archive Files Indexed**: ${report.checkedArchiveFiles} (historical archive files are read-only and never rewritten by repair)`,
		`- **Issues Found**: ${report.issues.length}`,
		...(repair ? [`- **Issues Repaired**: ${report.repairedCount}`] : []),
		''
	]

	if (issues.length > 0) {
		lines.push('| Code | Severity | Task | File | Repaired | Details |')
		lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |')
		for (const iss of issues) {
			lines.push(
				`| \`${iss.code}\` | ${iss.severity} | ${iss.taskId || '-'} | \`${iss.file}\` | ${iss.repaired ? 'yes' : 'no'} | ${iss.message.replace(/\|/g, '\\|')} |`
			)
		}
	}

	return untrustedTextResult(lines.join('\n'))
}

