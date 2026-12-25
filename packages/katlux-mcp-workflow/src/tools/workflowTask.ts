import { basename, resolve } from 'node:path'
import { z } from 'zod'
import {
	assertSafeWorkspace,
	createWorkspaceFS,
	DEFAULT_CHECK_SCRIPTS,
	DEFAULT_TEST_SCRIPTS,
	getPinnedServerRoot,
	isDescendantOf,
	MAX_SAFE_EXEC_TIMEOUT_MS,
	resolveAllowExecEnv,
	safeExec,
	toCanonical,
	wrapUntrustedWorkspaceContent,
	type IMcpToolResult
} from '@katlux/mcp-core'
import {
	allocateNextTaskId,
	getTodoPaths,
	loadActiveTasks,
	syncArchiveMilestoneIndex,
	syncTodoIndex
} from '../indexManager.js'
import { enforceOneTaskOneConcernGate } from '../concernGate.js'
import {
	extractIdParts,
	formatCanonicalPriority,
	normalizeTaskStatus,
	serializeCanonicalTask,
	slugifyTitle
} from '../parser.js'
import { CANONICAL_TASK_STATUSES } from '../constants.js'
import type {
	IParsedTask,
	ISubtaskEntry,
	ITaskCriterion,
	IWorkflowTaskArgs,
	IWorkflowTaskCriterionInput,
	IWorkflowTaskOptions,
	TCanonicalTaskStatus
} from '@katlux/mcp-workflow/types'

const TODAY_ISO = () => new Date().toISOString().slice(0, 10)

const CriterionInputSchema = z.union([
	z.string().min(1),
	z.object({
		text: z.string().min(1),
		checked: z.boolean().optional()
	})
])

const CriterionUpdateSchema = z.object({
	index: z.number().int().min(0).optional(),
	match: z.string().min(1).optional(),
	checked: z.boolean()
})

export const WorkflowTaskSchema = z.object({
	cwd: z.string().optional(),
	action: z.enum(['create', 'update', 'transition', 'archive']),
	id: z.string().optional(),
	parentId: z.string().optional(),
	prefix: z.enum(['TASK', 'BUG', 'DEBT', 'RFC']).optional(),
	title: z.string().optional(),
	priority: z.string().optional(),
	type: z.string().optional(),
	dependencies: z.string().optional(),
	problem: z.string().optional(),
	scope: z.union([z.string(), z.array(z.string())]).optional(),
	notes: z.string().optional(),
	acceptanceCriteria: z.union([z.string(), z.array(CriterionInputSchema)]).optional(),
	addCriteria: z.union([z.string(), z.array(CriterionInputSchema)]).optional(),
	criteriaUpdates: z.union([z.string(), z.array(CriterionUpdateSchema)]).optional(),
	status: z.string().optional(),
	milestone: z.string().optional(),
	component: z.string().optional(),
	runCheck: z.boolean().optional(),
	runTest: z.boolean().optional(),
	tokensSpent: z.number().min(0).optional()
})

function errorResult(message: string): IMcpToolResult {
	return {
		isError: true,
		content: [{ type: 'text', text: message }]
	}
}

function untrustedErrorResult(message: string): IMcpToolResult {
	return {
		isError: true,
		content: [
			{
				type: 'text',
				text: wrapUntrustedWorkspaceContent(message),
				annotations: { audience: ['assistant'] },
				_meta: { untrustedWorkspaceContent: true, contentOrigin: 'workspace' }
			}
		]
	}
}

function normalizeScope(scope?: string | string[]): string {
	if (!scope) return ''
	if (Array.isArray(scope)) {
		return scope.map(s => (s.trim().startsWith('-') ? s.trim() : `- ${s.trim()}`)).join('\n')
	}
	return scope.trim()
}

function normalizeCriteriaInputArg(
	input?: string | Array<string | { text?: string; checked?: boolean }>
): Array<string | IWorkflowTaskCriterionInput> {
	if (!input) return []
	if (Array.isArray(input)) {
		return input
			.map(item =>
				typeof item === 'string'
					? item
					: item.text
						? { text: item.text, checked: item.checked }
						: ''
			)
			.filter(item => (typeof item === 'string' ? item.length > 0 : item.text.length > 0))
	}
	const trimmed = input.trim()
	if (!trimmed) return []
	if (trimmed.startsWith('[')) {
		try {
			const parsed = JSON.parse(trimmed)
			if (Array.isArray(parsed)) return parsed as Array<string | IWorkflowTaskCriterionInput>
		} catch {
			// Fall back to line/semicolon split
		}
	}
	return trimmed
		.split(/[\n;]+/)
		.map(s => s.replace(/^\s*[-*]\s*(?:\[[ xX]\]\s*)?/, '').trim())
		.filter(Boolean)
}

function normalizeCriteriaUpdatesArg(
	input?: string | Array<{ index?: number; match?: string; checked?: boolean }>
): Array<{ index?: number; match?: string; checked: boolean }> {
	if (!input) return []
	if (Array.isArray(input)) {
		return input.map(cu => ({
			index: cu.index,
			match: cu.match,
			checked: Boolean(cu.checked)
		}))
	}
	const trimmed = input.trim()
	if (!trimmed) return []
	if (trimmed.startsWith('[')) {
		try {
			const parsed = JSON.parse(trimmed)
			if (Array.isArray(parsed)) return parsed as Array<{ index?: number; match?: string; checked: boolean }>
		} catch {
			// Fall back to delimiter split
		}
	}
	return trimmed
		.split(/[,;\n]+/)
		.map(s => s.trim())
		.filter(Boolean)
		.map(token => (/^\d+$/.test(token) ? { index: Number(token), checked: true } : { match: token, checked: true }))
}

function normalizeCriteriaList(items: Array<string | IWorkflowTaskCriterionInput>): ITaskCriterion[] {
	return items.map((item, idx) => {
		if (typeof item === 'string') {
			return { index: idx, checked: false, text: item.trim() }
		}
		return { index: idx, checked: Boolean(item.checked), text: item.text.trim() }
	})
}

function validateCanonicalStatusExact(raw?: string): raw is (typeof CANONICAL_TASK_STATUSES)[number] {
	return typeof raw === 'string' && (CANONICAL_TASK_STATUSES as readonly string[]).includes(raw.trim())
}

function readRootPackageScripts(root: string): Record<string, string> {
	try {
		const fs = createWorkspaceFS(root)
		if (!fs.exists('package.json')) return {}
		const pkg = JSON.parse(fs.readFile('package.json')) as { scripts?: Record<string, unknown> }
		if (!pkg.scripts || typeof pkg.scripts !== 'object') return {}
		const result: Record<string, string> = {}
		for (const [key, value] of Object.entries(pkg.scripts)) {
			if (typeof value === 'string') result[key] = value
		}
		return result
	} catch {
		return {}
	}
}

function isPlaceholderTestScript(command: string): boolean {
	return /echo\s+["']?Error:\s*no test specified/i.test(command)
}

function resolveSlotScripts(
	scripts: Record<string, string>,
	slot: 'check' | 'test'
): string[] {
	if (slot === 'check') {
		if (typeof scripts['ai:check'] === 'string') return ['ai:check']
		if (typeof scripts['check'] === 'string') return ['check']
		return ['typecheck', 'lint'].filter(name => typeof scripts[name] === 'string')
	}
	if (typeof scripts['ai:test'] === 'string') return ['ai:test']
	if (typeof scripts['test:unit'] === 'string') return ['test:unit']
	if (typeof scripts['test'] === 'string' && !isPlaceholderTestScript(scripts['test'])) return ['test']
	return []
}

function isNotesSectionHeading(heading: string): boolean {
	return heading.replace(/^\d+\.\s*/, '').trim().toLowerCase() === 'notes'
}

function hasVerificationNote(task: IParsedTask): boolean {
	const note = task.extraSections.find(s => isNotesSectionHeading(s.heading))
	return Boolean(note && note.body.trim().length > 0)
}

function enforceVerificationNoteGate(
	task: IParsedTask,
	targetStatus: string,
	allowExec: boolean
): string | null {
	if (targetStatus !== '[x] CLOSED' || allowExec) return null
	if (!hasVerificationNote(task)) {
		return `Close gate blocked ${task.id}: Cannot transition to "[x] CLOSED" without recording verification notes (commands run and pass/fail results, or an explicit waiver when none are configured). Pass "notes", or enable --allow-exec to run package.json check and test scripts automatically.`
	}
	return null
}

function runCompletionGates(
	requestedRoot: string,
	runCheck?: boolean,
	runTest?: boolean,
	allowExec: boolean = false
): { message: string; untrusted: boolean } | null {
	if (!allowExec) {
		if (runCheck === true || runTest === true) {
			return {
				message:
					'Security Error: Completion gate execution (runCheck/runTest) is disabled by default. Start the MCP server with --allow-exec or set KATLUX_MCP_ALLOW_EXEC=1 to enable executing package.json check/test scripts.',
				untrusted: false
			}
		}
		return null
	}

	const pinnedRoot = getPinnedServerRoot()
	const canonicalRequested = toCanonical(requestedRoot)
	const requestedScripts = canonicalRequested !== pinnedRoot ? readRootPackageScripts(requestedRoot) : {}
	const hasSubdirCheck = resolveSlotScripts(requestedScripts, 'check').length > 0
	const hasSubdirTest = resolveSlotScripts(requestedScripts, 'test').length > 0

	if (
		canonicalRequested !== pinnedRoot &&
		(runCheck === true ||
			runTest === true ||
			(runCheck !== false && hasSubdirCheck) ||
			(runTest !== false && hasSubdirTest))
	) {
		return {
			message: `Security Error: Completion gates (runCheck/runTest) are pinned strictly to the workspace root (${pinnedRoot}); subdirectory "${requestedRoot}" cannot target a subdirectory package.json.`,
			untrusted: false
		}
	}

	const rootScripts = readRootPackageScripts(pinnedRoot)
	const checkScripts = resolveSlotScripts(rootScripts, 'check')
	const testScripts = resolveSlotScripts(rootScripts, 'test')

	if (runCheck !== false && checkScripts.length === 0) {
		return {
			message: `Completion gate failed: No check script found in root package.json (checked: ${DEFAULT_CHECK_SCRIPTS.join(', ')}). Add a check script, or pass runCheck: false with an explicit verification waiver in notes.`,
			untrusted: false
		}
	}
	if (runTest !== false && testScripts.length === 0) {
		return {
			message: `Completion gate failed: No test script found in root package.json (checked: ${DEFAULT_TEST_SCRIPTS.join(', ')}). Add a test script, or pass runTest: false with an explicit verification waiver in notes.`,
			untrusted: false
		}
	}

	const scriptsToRun: string[] = [
		...(runCheck !== false ? checkScripts : []),
		...(runTest !== false ? testScripts : [])
	]

	for (const script of scriptsToRun) {
		const res = safeExec({
			command: 'npm',
			args: ['run', script],
			cwd: pinnedRoot,
			timeoutMs: process.env.KATLUX_MCP_EXEC_TIMEOUT_MS ? undefined : MAX_SAFE_EXEC_TIMEOUT_MS
		})
		if (!res.ok) {
			if (res.securityBlocked || res.rateLimited) {
				return {
					message: res.errorMessage || `Completion gate "npm run ${script}" blocked by SafeExec policy.`,
					untrusted: false
				}
			}
			return {
				message: `Completion gate "npm run ${script}" failed:\n${res.errorMessage || 'Unknown error'}`,
				untrusted: true
			}
		}
	}
	return null
}

function enforceCloseGate(task: IParsedTask, targetStatus: string): string | null {
	if (targetStatus !== '[x] CLOSED') return null
	if (task.acceptanceCriteria.length === 0) {
		return `Close gate blocked ${task.id}: Cannot transition to "[x] CLOSED" without defined acceptance criteria.`
	}
	const unchecked = task.acceptanceCriteria.filter(c => !c.checked)
	if (unchecked.length > 0) {
		const list = unchecked.map(c => `  - [ ] [${c.index}] ${c.text}`).join('\n')
		return `Close gate blocked ${task.id}: Cannot transition to "[x] CLOSED" while ${unchecked.length} acceptance criterion(s) remain unchecked:\n${list}`
	}
	return null
}

function resolveParentId(task: IParsedTask): string | null {
	if (task.parentId?.trim()) {
		return extractIdParts(task.parentId).id.toUpperCase()
	}
	const match = /^([A-Z]+-\d+)-\d+$/i.exec(task.id)
	return match ? match[1].toUpperCase() : null
}

function findOpenSubtasks(root: string, parent: IParsedTask): string[] {
	const parentId = parent.id.toUpperCase()
	const open = new Set<string>()
	const active = loadActiveTasks(root)
	for (const t of active) {
		if (resolveParentId(t) === parentId && normalizeTaskStatus(t.status) !== '[x] CLOSED') {
			open.add(t.id.toUpperCase())
		}
	}
	for (const sub of parent.subtasks || []) {
		if (normalizeTaskStatus(sub.status) !== '[x] CLOSED') {
			open.add(sub.id.toUpperCase())
		}
	}
	return Array.from(open)
}

function applyCriteriaStatusStateMachine(
	root: string,
	task: IParsedTask,
	explicitStatus?: string
): { status: TCanonicalTaskStatus; autoClosed: boolean; reopened: boolean; error?: string } {
	const total = task.acceptanceCriteria.length
	const checked = task.acceptanceCriteria.filter(c => c.checked).length
	const currentStatus: TCanonicalTaskStatus = normalizeTaskStatus(task.status) || '[ ] TODO'
	const openSubtasks = findOpenSubtasks(root, task)

	if (explicitStatus !== undefined) {
		const target = explicitStatus as TCanonicalTaskStatus
		if (checked > 0 && checked < total) {
			if (target !== '[~] IN PROGRESS' && target !== 'PAUSED (Feature Freeze)') {
				return {
					status: currentStatus,
					autoClosed: false,
					reopened: false,
					error: `Criteria state error on ${task.id}: With ${checked}/${total} acceptance criteria checked, status must be "[~] IN PROGRESS" or "PAUSED (Feature Freeze)" (received "${target}").`
				}
			}
		}
		if (target === '[x] CLOSED') {
			const closeError = enforceCloseGate(task, target)
			if (closeError) {
				return { status: currentStatus, autoClosed: false, reopened: false, error: closeError }
			}
			if (openSubtasks.length > 0) {
				return {
					status: currentStatus,
					autoClosed: false,
					reopened: false,
					error: `Close gate blocked ${task.id}: Cannot transition to "[x] CLOSED" while open subtask(s) remain: ${openSubtasks.join(', ')}.`
				}
			}
		}
		return {
			status: target,
			autoClosed: false,
			reopened: currentStatus === '[x] CLOSED' && target !== '[x] CLOSED'
		}
	}

	// No explicit status passed: derive from criteria & subtasks
	if (total >= 1 && checked === total) {
		if (openSubtasks.length === 0) {
			return {
				status: '[x] CLOSED',
				autoClosed: currentStatus !== '[x] CLOSED',
				reopened: false
			}
		}
		return {
			status: currentStatus === '[x] CLOSED' ? '[~] IN PROGRESS' : currentStatus,
			autoClosed: false,
			reopened: currentStatus === '[x] CLOSED'
		}
	}

	if (checked > 0 && checked < total) {
		if (currentStatus === '[ ] TODO' || currentStatus === '[x] CLOSED') {
			return {
				status: '[~] IN PROGRESS',
				autoClosed: false,
				reopened: currentStatus === '[x] CLOSED'
			}
		}
		return { status: currentStatus, autoClosed: false, reopened: false }
	}

	// checked === 0
	if (currentStatus === '[x] CLOSED') {
		return { status: '[~] IN PROGRESS', autoClosed: false, reopened: true }
	}
	return { status: currentStatus, autoClosed: false, reopened: false }
}

function syncSubtaskToParent(
	root: string,
	subtask: IParsedTask,
	allowExec: boolean = false,
	completionGatesPassed: boolean = false
): string {
	const parentId = resolveParentId(subtask)
	if (!parentId) return ''

	const active = loadActiveTasks(root)
	const parent = active.find(t => t.id.toUpperCase() === parentId)
	if (!parent) return ''

	const canonicalSubStatus = normalizeTaskStatus(subtask.status) || subtask.status
	const existingList: ISubtaskEntry[] = parent.subtasks ? parent.subtasks.map(s => ({ ...s })) : []
	const existingIdx = existingList.findIndex(s => s.id.toUpperCase() === subtask.id.toUpperCase())
	let changed = false

	if (existingIdx >= 0) {
		if (
			existingList[existingIdx].status !== canonicalSubStatus ||
			existingList[existingIdx].title !== subtask.title
		) {
			existingList[existingIdx] = {
				id: subtask.id,
				title: subtask.title,
				status: canonicalSubStatus
			}
			changed = true
		}
	} else {
		existingList.push({
			id: subtask.id,
			title: subtask.title,
			status: canonicalSubStatus
		})
		changed = true
	}

	let parentNote = ''
	const updatedParent: IParsedTask = {
		...parent,
		subtasks: existingList,
		updated: TODAY_ISO()
	}

	const subtaskRegex = new RegExp(`^${parentId}-\\d+$`, 'i')
	const subtasks = active.filter(t => resolveParentId(t) === parentId || subtaskRegex.test(t.id))
	const allSubtasksClosed =
		subtasks.length > 0 &&
		subtasks.every(s =>
			s.id.toUpperCase() === subtask.id.toUpperCase()
				? canonicalSubStatus === '[x] CLOSED'
				: normalizeTaskStatus(s.status) === '[x] CLOSED'
		) &&
		existingList.every(s => normalizeTaskStatus(s.status) === '[x] CLOSED')

	if (allSubtasksClosed && normalizeTaskStatus(parent.status) !== '[x] CLOSED') {
		const closeError = enforceCloseGate(parent, '[x] CLOSED')
		const noteError = closeError ? null : enforceVerificationNoteGate(parent, '[x] CLOSED', allowExec && completionGatesPassed)
		if (!closeError && !noteError) {
			updatedParent.status = '[x] CLOSED'
			updatedParent.statusIsCanonical = true
			updatedParent.closedAt = new Date().toISOString()
			changed = true
			parentNote = `\n- Auto-completed parent task **${updatedParent.id}** (all ${existingList.length} subtask(s) closed)`
		} else {
			const reason = closeError ? 'unchecked or missing acceptance criteria' : 'missing verification notes'
			parentNote = `\n- Parent task **${updatedParent.id}** kept open (close gate blocked: ${reason})`
		}
	} else if (changed) {
		parentNote = `\n- Synced subtask **${subtask.id}** status (\`${canonicalSubStatus}\`) in parent **${updatedParent.id}**`
	}

	if (changed) {
		createWorkspaceFS(root).writeFile(updatedParent.filePath, serializeCanonicalTask(updatedParent), 'utf-8')
	}
	return parentNote
}

function applyCriteriaAndNotesMutations(
	task: IParsedTask,
	args: {
		notes?: string
		addCriteria?: string | Array<string | { text?: string; checked?: boolean }>
		criteriaUpdates?: string | Array<{ index?: number; match?: string; checked?: boolean }>
		tokensSpent?: number
	}
): string | null {
	if (args.notes !== undefined) {
		const noteIdx = task.extraSections.findIndex(s => isNotesSectionHeading(s.heading))
		if (noteIdx >= 0) {
			task.extraSections[noteIdx].body = args.notes.trim()
		} else if (args.notes.trim()) {
			task.extraSections.push({ heading: 'Notes', body: args.notes.trim() })
		}
	}

	const addCriteriaList = normalizeCriteriaInputArg(args.addCriteria)
	if (addCriteriaList.length > 0) {
		if (addCriteriaList.some(item => typeof item !== 'string' && Boolean(item.checked))) {
			return 'Validation error: Added acceptance criteria cannot be pre-checked via "addCriteria". Add them unchecked and verify them separately.'
		}
		for (const item of addCriteriaList) {
			const text = typeof item === 'string' ? item.trim() : item.text.trim()
			task.acceptanceCriteria.push({
				index: task.acceptanceCriteria.length,
				checked: false,
				text
			})
		}
	}

	const criteriaUpdatesList = normalizeCriteriaUpdatesArg(args.criteriaUpdates)
	if (criteriaUpdatesList.length > 0) {
		for (const cu of criteriaUpdatesList) {
			if (cu.index !== undefined) {
				const target = task.acceptanceCriteria[cu.index]
				if (!target) {
					return `Criterion index ${cu.index} out of bounds for ${task.id} (0..${task.acceptanceCriteria.length - 1}).`
				}
				target.checked = cu.checked
			} else if (cu.match) {
				const needle = cu.match.toLowerCase()
				const matches = task.acceptanceCriteria.filter(c => c.text.toLowerCase().includes(needle))
				if (matches.length === 0) {
					return `No acceptance criterion matched substring "${cu.match}" on ${task.id}.`
				}
				for (const m of matches) m.checked = cu.checked
			}
		}
	}

	if (args.tokensSpent !== undefined) {
		task.tokensSpent = args.tokensSpent
	}

	return null
}

function findActiveTaskById(root: string, idInput?: string): IParsedTask | null {
	if (!idInput) return null
	const target = extractIdParts(idInput).id.toUpperCase()
	const active = loadActiveTasks(root)
	return active.find(t => t.id.toUpperCase() === target) || null
}

export function handleWorkflowTask(
	rawArgs: IWorkflowTaskArgs,
	defaultCwd?: string,
	options?: IWorkflowTaskOptions
): IMcpToolResult {
	const allowExec = options?.allowExec ?? resolveAllowExecEnv(process.env.KATLUX_MCP_ALLOW_EXEC)
	const parsedArgs = WorkflowTaskSchema.safeParse(rawArgs)
	if (!parsedArgs.success) {
		return errorResult(`Schema validation error: ${parsedArgs.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
	}

	const args = parsedArgs.data
	let root: string
	try {
		root = assertSafeWorkspace(args.cwd || defaultCwd)
	} catch (error) {
		return errorResult(`Workspace security error: ${error instanceof Error ? error.message : String(error)}`)
	}

	const { tasksDir, archiveDir } = getTodoPaths(root)

	if (args.action === 'create') {
		if (args.id !== undefined && args.id.trim() !== '') {
			return errorResult(
				'Validation error: "id" must not be provided for action="create". Task ID and filename (<ID>-<slug>.md) are allocated automatically from "prefix" and "title".'
			)
		}
		if (!args.title?.trim()) return errorResult('Validation error: "title" is required for action="create".')
		if (!args.problem?.trim()) return errorResult('Validation error: "problem" is required for action="create".')
		const scopeText = normalizeScope(args.scope)
		if (!scopeText) return errorResult('Validation error: "scope" is required for action="create".')
		const rawCriteria = normalizeCriteriaInputArg(args.acceptanceCriteria)
		if (rawCriteria.length === 0) {
			return errorResult('Validation error: At least one entry in "acceptanceCriteria" is required for action="create".')
		}

		const status = args.status !== undefined ? args.status.trim() : '[ ] TODO'
		if (!validateCanonicalStatusExact(status)) {
			return errorResult(`Invalid status "${status}". Allowed canonical statuses: ${CANONICAL_TASK_STATUSES.map(s => `"${s}"`).join(', ')}.`)
		}
		if (status === '[x] CLOSED') {
			return errorResult('Validation error: Cannot create a task directly with status "[x] CLOSED". Create it as "[ ] TODO" or "[~] IN PROGRESS" and transition it after verification.')
		}
		if (rawCriteria.some(c => typeof c !== 'string' && Boolean(c.checked))) {
			return errorResult('Validation error: Acceptance criteria cannot be pre-checked during action="create".')
		}

		const id = allocateNextTaskId(root, args.prefix || 'TASK', args.parentId)
		const criteria = normalizeCriteriaList(rawCriteria)
		const { prefix, numericId } = extractIdParts(id)
		const fileName = `${id}-${slugifyTitle(args.title)}.md`
		const absFile = resolve(tasksDir, fileName)
		if (!isDescendantOf(tasksDir, absFile)) {
			return errorResult(`Security error: Invalid task path "${absFile}".`)
		}

		const task: IParsedTask = {
			id,
			prefix,
			numericId,
			title: args.title.trim(),
			filePath: absFile,
			relPath: `todo/tasks/${fileName}`,
			priority: formatCanonicalPriority(args.priority),
			type: args.type?.trim(),
			created: TODAY_ISO(),
			createdAt: new Date().toISOString(),
			closedAt: undefined,
			tokensSpent: args.tokensSpent,
			status,
			statusIsCanonical: true,
			dependencies: args.dependencies?.trim(),
			milestone: args.milestone?.trim(),
			component: args.component?.trim(),
			...(args.parentId ? { parentId: extractIdParts(args.parentId).id.toUpperCase() } : {}),
			problem: args.problem.trim(),
			scope: scopeText,
			acceptanceCriteria: criteria,
			extraSections: args.notes?.trim() ? [{ heading: 'Notes', body: args.notes.trim() }] : [],
			legacyFormat: false,
			formatIssues: [],
			backtickPaths: []
		}

		const closeError = enforceCloseGate(task, status)
		if (closeError) return errorResult(closeError)

		const concernError = enforceOneTaskOneConcernGate(task)
		if (concernError) return errorResult(concernError)

		const fs = createWorkspaceFS(root)
		fs.mkdir(tasksDir, { recursive: true })
		fs.writeFile(absFile, serializeCanonicalTask(task), 'utf-8')
		const parentSyncNote = syncSubtaskToParent(root, task, allowExec)
		syncTodoIndex(root)

		return {
			content: [
				{
					type: 'text',
					text: `Created task **${task.id}**: ${task.title}\n- File: \`${task.relPath}\`\n- Status: \`${task.status}\`\n- Criteria: ${task.acceptanceCriteria.filter(c => c.checked).length}/${task.acceptanceCriteria.length} checked\n- Updated \`todo/INDEX.md\`${parentSyncNote}`
				}
			]
		}
	}

	if (!args.id) {
		return errorResult(`Validation error: "id" is required for action="${args.action}".`)
	}

	const existing = findActiveTaskById(root, args.id)
	if (!existing) {
		return errorResult(`Task "${args.id}" was not found in todo/tasks/. Use katlux_workflow_inspect (action="list" or "archive") to verify task location.`)
	}

	if (args.action === 'update') {
		const updated: IParsedTask = {
			...existing,
			title: args.title?.trim() || existing.title,
			priority: args.priority !== undefined ? formatCanonicalPriority(args.priority) : existing.priority,
			type: args.type !== undefined ? args.type.trim() || undefined : existing.type,
			dependencies: args.dependencies !== undefined ? args.dependencies.trim() || undefined : existing.dependencies,
			milestone: args.milestone !== undefined ? args.milestone.trim() || undefined : existing.milestone,
			component: args.component !== undefined ? args.component.trim() || undefined : existing.component,
			problem: args.problem !== undefined ? args.problem.trim() : existing.problem,
			scope: args.scope !== undefined ? normalizeScope(args.scope) : existing.scope,
			updated: TODAY_ISO(),
			acceptanceCriteria: existing.acceptanceCriteria.map(c => ({ ...c })),
			extraSections: existing.extraSections.map(s => ({ ...s }))
		}

		const mutationError = applyCriteriaAndNotesMutations(updated, args)
		if (mutationError) return errorResult(mutationError)

		let explicitStatus: string | undefined
		if (args.status !== undefined) {
			explicitStatus = args.status.trim()
			if (!validateCanonicalStatusExact(explicitStatus)) {
				return errorResult(`Invalid status "${args.status}". Allowed canonical statuses: ${CANONICAL_TASK_STATUSES.map(s => `"${s}"`).join(', ')}.`)
			}
		}

		const stateResult = applyCriteriaStatusStateMachine(root, updated, explicitStatus)
		if (stateResult.error) return errorResult(stateResult.error)

		let autoCloseDeferredNote = ''
		let updateGatesPassed = false
		if (stateResult.status === '[x] CLOSED' && (explicitStatus === '[x] CLOSED' || stateResult.autoClosed)) {
			if (explicitStatus === '[x] CLOSED') {
				const gateError = runCompletionGates(root, args.runCheck, args.runTest, allowExec)
				if (gateError) {
					return gateError.untrusted ? untrustedErrorResult(gateError.message) : errorResult(gateError.message)
				}
				updateGatesPassed = allowExec && args.runCheck !== false && args.runTest !== false
				const noteError = enforceVerificationNoteGate(updated, stateResult.status, allowExec)
				if (noteError) return errorResult(noteError)
				updated.closedAt = new Date().toISOString()
			} else {
				// Implicit auto-close: only close when all gates pass; otherwise save criteria as IN PROGRESS.
				const gateError = runCompletionGates(root, args.runCheck, args.runTest, allowExec)
				const noteError = gateError ? null : enforceVerificationNoteGate(updated, stateResult.status, allowExec)
				if (gateError || noteError) {
					stateResult.status = '[~] IN PROGRESS'
					stateResult.autoClosed = false
					autoCloseDeferredNote = '\n- Auto-close deferred: status kept at `[~] IN PROGRESS` until close gates pass.'
				} else {
					updateGatesPassed = allowExec && args.runCheck !== false && args.runTest !== false
					updated.closedAt = new Date().toISOString()
				}
			}
		} else if (stateResult.reopened) {
			updated.closedAt = undefined
		}
		updated.status = stateResult.status
		updated.statusIsCanonical = true

		if (args.addCriteria?.length || args.scope !== undefined || args.problem !== undefined || args.component !== undefined || args.title !== undefined) {
			const concernError = enforceOneTaskOneConcernGate(updated)
			if (concernError) return errorResult(concernError)
		}

		const fs = createWorkspaceFS(root)
		fs.writeFile(updated.filePath, serializeCanonicalTask(updated), 'utf-8')
		const autoCompletedNote = syncSubtaskToParent(root, updated, allowExec, updateGatesPassed)
		syncTodoIndex(root)

		const checkedCount = updated.acceptanceCriteria.filter(c => c.checked).length
		return {
			content: [
				{
					type: 'text',
					text: `Updated task **${updated.id}**: ${updated.title}\n- File: \`${updated.relPath}\`\n- Status: \`${updated.status}\`\n- Criteria: ${checkedCount}/${updated.acceptanceCriteria.length} checked\n- Updated \`todo/INDEX.md\`${autoCloseDeferredNote}${autoCompletedNote}`
				}
			]
		}
	}

	if (args.action === 'transition') {
		if (!args.status) {
			return errorResult('Validation error: "status" is required for action="transition".')
		}
		const targetStatus = args.status.trim()
		if (!validateCanonicalStatusExact(targetStatus)) {
			return errorResult(`Invalid status "${args.status}". Allowed canonical statuses: ${CANONICAL_TASK_STATUSES.map(s => `"${s}"`).join(', ')}.`)
		}

		const updated: IParsedTask = {
			...existing,
			updated: TODAY_ISO(),
			acceptanceCriteria: existing.acceptanceCriteria.map(c => ({ ...c })),
			extraSections: existing.extraSections.map(s => ({ ...s }))
		}

		const mutationError = applyCriteriaAndNotesMutations(updated, args)
		if (mutationError) return errorResult(mutationError)

		const stateResult = applyCriteriaStatusStateMachine(root, updated, targetStatus)
		if (stateResult.error) return errorResult(stateResult.error)

		if (args.addCriteria?.length) {
			const concernError = enforceOneTaskOneConcernGate(updated)
			if (concernError) return errorResult(concernError)
		}

		let transitionGatesPassed = false
		if (targetStatus === '[x] CLOSED') {
			const gateError = runCompletionGates(root, args.runCheck, args.runTest, allowExec)
			if (gateError) {
				return gateError.untrusted ? untrustedErrorResult(gateError.message) : errorResult(gateError.message)
			}
			transitionGatesPassed = allowExec && args.runCheck !== false && args.runTest !== false
			const noteError = enforceVerificationNoteGate(updated, targetStatus, allowExec)
			if (noteError) return errorResult(noteError)
			updated.closedAt = new Date().toISOString()
		} else if (stateResult.reopened) {
			updated.closedAt = undefined
		}

		updated.status = stateResult.status
		updated.statusIsCanonical = true

		const fs = createWorkspaceFS(root)
		fs.writeFile(updated.filePath, serializeCanonicalTask(updated), 'utf-8')
		const autoCompletedNote = syncSubtaskToParent(root, updated, allowExec, transitionGatesPassed)
		syncTodoIndex(root)

		const checkedCount = updated.acceptanceCriteria.filter(c => c.checked).length
		return {
			content: [
				{
					type: 'text',
					text: `Transitioned **${updated.id}** to \`${updated.status}\`\n- File: \`${updated.relPath}\`\n- Criteria: ${checkedCount}/${updated.acceptanceCriteria.length} checked\n- Updated \`todo/INDEX.md\`${autoCompletedNote}`
				}
			]
		}
	}

	// action === 'archive'
	const milestone = args.milestone?.trim().replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^-+|-+$/g, '')
	if (!milestone) {
		return errorResult('Validation error: "milestone" (e.g. "sprint-04" or "alpha-25") is required for action="archive".')
	}

	const currentCanonical = normalizeTaskStatus(existing.status)
	if (currentCanonical !== '[x] CLOSED') {
		return errorResult(`Archive blocked ${existing.id}: Task status is "${existing.status}" instead of "[x] CLOSED". Transition to "[x] CLOSED" first.`)
	}
	const archiveCloseError = enforceCloseGate(existing, '[x] CLOSED')
	if (archiveCloseError) {
		return errorResult(archiveCloseError)
	}
	const archiveOpenSubtasks = findOpenSubtasks(root, existing)
	if (archiveOpenSubtasks.length > 0) {
		return errorResult(`Archive blocked ${existing.id}: Open subtask(s) remain: ${archiveOpenSubtasks.join(', ')}.`)
	}
	const archiveNoteError = enforceVerificationNoteGate(existing, '[x] CLOSED', allowExec)
	if (archiveNoteError) {
		return errorResult(archiveNoteError)
	}

	const targetDir = resolve(archiveDir, milestone, 'tasks')
	const destPath = resolve(targetDir, basename(existing.filePath))
	if (!isDescendantOf(archiveDir, destPath)) {
		return errorResult(`Security error: Invalid archive destination "${destPath}".`)
	}

	const fs = createWorkspaceFS(root)
	fs.mkdir(targetDir, { recursive: true })
	const contentToArchive = fs.readFile(existing.filePath, 'utf-8')
	fs.writeFile(destPath, contentToArchive, 'utf-8')
	if (fs.exists(existing.filePath) && existing.filePath !== destPath) {
		fs.unlink(existing.filePath)
	}

	syncArchiveMilestoneIndex(root, milestone)
	syncTodoIndex(root)

	return {
		content: [
			{
				type: 'text',
				text: `Archived **${existing.id}** to \`todo/archive/${milestone}/tasks/${basename(existing.filePath)}\`\n- Updated \`todo/archive/${milestone}/INDEX.md\`\n- Removed from active queue in \`todo/INDEX.md\``
			}
		]
	}
}
