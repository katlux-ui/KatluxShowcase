import { join, resolve } from 'node:path'
import { createWorkspaceFS } from '@katlux/mcp-core'
import { getTodoPaths, loadActiveTasks, syncTodoIndex } from './indexManager.js'
import { extractIdParts, normalizeTaskStatus, parseTaskMarkdown, serializeCanonicalTask } from './parser.js'
import type {
	IMigrationChange,
	IMigrationOptions,
	IMigrationResult,
	IParsedTask,
	ISubtaskEntry
} from '@katlux/mcp-workflow/types'

function loadArchivedTasks(root: string): IParsedTask[] {
	const fs = createWorkspaceFS(root)
	const { archiveDir } = getTodoPaths(root)
	if (!fs.exists(archiveDir)) return []

	const results: IParsedTask[] = []
	const walk = (dir: string) => {
		for (const entry of fs.readdir(dir)) {
			const full = join(dir, entry.name)
			if (entry.isDirectory()) {
				walk(full)
			} else if (
				entry.isFile() &&
				entry.name.endsWith('.md') &&
				entry.name.toUpperCase() !== 'README.MD' &&
				entry.name.toUpperCase() !== 'INDEX.MD'
			) {
				const raw = fs.readFile(full, 'utf-8')
				results.push(parseTaskMarkdown(raw, full, root))
			}
		}
	}
	walk(archiveDir)
	return results
}

/**
 * Infers the canonical parent ID for a subtask ID (e.g. `TASK-277-01` -> `TASK-277`).
 * Returns `null` when the ID is not a subtask ID.
 */
export function inferParentTaskId(rawId: string): string | null {
	const parts = extractIdParts(rawId)
	if (parts.subNumericId === undefined) return null
	return `${parts.prefix}-${String(parts.numericId).padStart(3, '0')}`
}

function subtasksEqual(a: ISubtaskEntry[] | undefined, b: ISubtaskEntry[]): boolean {
	if (!a || a.length !== b.length) return false
	for (let i = 0; i < a.length; i++) {
		const leftStatus = normalizeTaskStatus(a[i].status) || a[i].status
		const rightStatus = normalizeTaskStatus(b[i].status) || b[i].status
		if (a[i].id !== b[i].id || a[i].title !== b[i].title || leftStatus !== rightStatus) {
			return false
		}
	}
	return true
}

/**
 * Idempotently migrates active and archived tasks in `todo/tasks/` and `todo/archive/`:
 * 1. Detects subtasks by ID pattern (e.g. `TASK-277-01` -> `TASK-277`) and populates `Parent Task` (`parentId`).
 * 2. Populates or updates the `## Subtasks` section with current statuses on all parent/umbrella tasks.
 */
export function migrateActiveTasks(cwd?: string, options: IMigrationOptions = {}): IMigrationResult {
	const root = resolve(cwd || process.cwd())
	const dryRun = Boolean(options.dryRun)
	const fs = createWorkspaceFS(root)
	const activeTasks = loadActiveTasks(root)
	const archivedTasks = loadArchivedTasks(root)
	const tasks = [...activeTasks, ...archivedTasks]

	const taskById = new Map<string, IParsedTask>()
	for (const task of tasks) {
		taskById.set(task.id.toUpperCase(), task)
	}

	const subtasksByParent = new Map<string, ISubtaskEntry[]>()
	const modified = new Map<string, { task: IParsedTask; change: IMigrationChange }>()

	const getChange = (task: IParsedTask): IMigrationChange => {
		const key = task.id.toUpperCase()
		let entry = modified.get(key)
		if (!entry) {
			entry = {
				task,
				change: {
					id: task.id,
					filePath: task.filePath,
					relPath: task.relPath
				}
			}
			modified.set(key, entry)
		}
		return entry.change
	}

	// Pass 1: infer and populate parentId on subtasks, and group subtasks by parent ID.
	for (const task of tasks) {
		const inferredParent = inferParentTaskId(task.id)
		const effectiveParent = inferredParent || (task.parentId ? extractIdParts(task.parentId).id : null)

		if (inferredParent && task.parentId?.toUpperCase() !== inferredParent.toUpperCase()) {
			task.parentId = inferredParent
			const change = getChange(task)
			change.addedParentId = inferredParent
		}

		if (effectiveParent) {
			const parentKey = effectiveParent.toUpperCase()
			if (taskById.has(parentKey)) {
				const list = subtasksByParent.get(parentKey) || []
				list.push({
					id: task.id,
					title: task.title,
					status: normalizeTaskStatus(task.status) || '[ ] TODO'
				})
				subtasksByParent.set(parentKey, list)
			}
		}
	}

	// Pass 2: populate or update ## Subtasks on every parent/umbrella task that has active subtasks.
	for (const [parentKey, entries] of subtasksByParent.entries()) {
		const parent = taskById.get(parentKey)
		if (!parent) continue
		entries.sort((a, b) => a.id.localeCompare(b.id))
		if (!subtasksEqual(parent.subtasks, entries)) {
			parent.subtasks = entries
			const change = getChange(parent)
			change.updatedSubtasks = true
			change.subtaskCount = entries.length
		}
	}

	const changes: IMigrationChange[] = []
	for (const { task, change } of modified.values()) {
		changes.push(change)
		if (!dryRun) {
			fs.writeFile(task.filePath, serializeCanonicalTask(task), 'utf-8')
		}
	}

	if (!dryRun && changes.length > 0) {
		syncTodoIndex(root)
	}

	return {
		cwd: root,
		dryRun,
		scanned: tasks.length,
		updated: changes.length,
		changes
	}
}
