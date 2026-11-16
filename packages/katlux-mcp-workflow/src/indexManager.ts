import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, posix, relative, resolve } from 'node:path'
import { isDescendantOf } from '@katlux/mcp-core'
import { extractIdParts, normalizeTaskStatus, parseTaskMarkdown } from './parser.js'
import type { IArchiveEntry, IIndexRow, IParsedTask } from './types.js'

function toPosix(p: string): string {
	return p.split('\\').join('/')
}

export function getTodoPaths(root: string) {
	const todoDir = resolve(root, 'todo')
	return {
		todoDir,
		tasksDir: resolve(todoDir, 'tasks'),
		archiveDir: resolve(todoDir, 'archive'),
		indexPath: resolve(todoDir, 'INDEX.md')
	}
}

function collectMarkdownFiles(dir: string, recursive: boolean): string[] {
	if (!existsSync(dir)) return []
	const out: string[] = []
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name)
		if (entry.isDirectory()) {
			if (recursive) out.push(...collectMarkdownFiles(full, true))
		} else if (entry.isFile() && entry.name.endsWith('.md')) {
			const upper = entry.name.toUpperCase()
			if (upper === 'INDEX.MD' || upper === 'README.MD') continue
			out.push(full)
		}
	}
	return out.sort()
}

/**
 * Loads all active tasks inside `<root>/todo/tasks/`.
 */
export function loadActiveTasks(root: string): IParsedTask[] {
	const { tasksDir } = getTodoPaths(root)
	return collectMarkdownFiles(tasksDir, true).map(absPath => {
		const relPath = toPosix(relative(root, absPath))
		const content = readFileSync(absPath, 'utf-8')
		return parseTaskMarkdown(content, absPath, relPath)
	})
}

/**
 * Indexes all historical tasks inside `<root>/todo/archive/**`, tagging legacy/malformed files cleanly.
 */
export function loadArchiveEntries(root: string): Array<IArchiveEntry & { numericId: number }> {
	const { archiveDir } = getTodoPaths(root)
	return collectMarkdownFiles(archiveDir, true).map(absPath => {
		const relPath = toPosix(relative(root, absPath))
		const relFromArchive = toPosix(relative(archiveDir, absPath))
		const parts = relFromArchive.split('/')
		const milestone = parts.length > 1 ? parts[0] : 'unscoped'
		const content = readFileSync(absPath, 'utf-8')
		const parsed = parseTaskMarkdown(content, absPath, relPath)
		const checkedCount = parsed.acceptanceCriteria.filter(c => c.checked).length
		return {
			id: parsed.id,
			numericId: parsed.numericId,
			title: parsed.title,
			status: parsed.status,
			priority: parsed.priority,
			milestone,
			relPath,
			legacyFormat: parsed.legacyFormat,
			formatIssues: parsed.formatIssues,
			checkedCount,
			totalCount: parsed.acceptanceCriteria.length
		}
	})
}

/**
 * Computes the next unused numeric ID across both active `todo/tasks/` and `todo/archive/**`.
 */
export function allocateNextTaskId(root: string, prefix: 'TASK' | 'DEBT' = 'TASK'): string {
	const active = loadActiveTasks(root)
	const archived = loadArchiveEntries(root)
	let maxNum = 0

	for (const item of [...active, ...archived]) {
		const { numericId } = extractIdParts(item.id, item.relPath)
		if (numericId > maxNum) maxNum = numericId
	}

	return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`
}

/**
 * Parses markdown table rows from `todo/INDEX.md`.
 */
export function parseTodoIndexRows(indexContent: string): IIndexRow[] {
	const rows: IIndexRow[] = []
	const lines = indexContent.split(/\r?\n/)

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i].trim()
		if (!line.startsWith('|')) continue
		if (/^\|\s*:?-{2,}/.test(line)) continue
		if (/^\|\s*ID\s*\|/i.test(line)) continue

		const cells = line
			.split('|')
			.slice(1, -1)
			.map(c => c.trim())
		if (cells.length < 4) continue

		const idCell = cells[0]
		const linkMatch = idCell.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
		const id = linkMatch ? linkMatch[1].trim() : idCell.replace(/\*\*/g, '').trim()
		const linkPath = linkMatch ? linkMatch[2].trim() : ''
		if (!id) continue

		rows.push({
			id,
			linkPath,
			title: cells[1],
			priority: cells[2],
			status: cells[3],
			rawLine: i + 1
		})
	}

	return rows
}

function formatIndexStatus(status: string): string {
	const normalized = normalizeTaskStatus(status)
	if (normalized === '[x] CLOSED') return '**[x] CLOSED**'
	if (normalized === '[~] IN PROGRESS') return '**[~] IN PROGRESS**'
	return normalized || status
}

/**
 * Rebuilds the active task table inside `todo/INDEX.md` from actual files on disk,
 * preserving surrounding documentation sections such as rules and archive history.
 */
export function syncTodoIndex(root: string, activeTasks?: IParsedTask[]): void {
	const { todoDir, indexPath } = getTodoPaths(root)
	mkdirSync(todoDir, { recursive: true })

	const tasks = [...(activeTasks || loadActiveTasks(root))].sort((a, b) => {
		if (a.numericId !== b.numericId) return a.numericId - b.numericId
		return a.id.localeCompare(b.id)
	})

	const tableLines: string[] = [
		'| ID | Task | Priority | Status |',
		'| :--- | :--- | :--- | :--- |',
		...tasks.map(t => {
			const relFromTodo = toPosix(relative(todoDir, t.filePath))
			const safeTitle = t.title.replace(/\|/g, '\\|')
			return `| [${t.id}](${relFromTodo}) | ${safeTitle} | ${t.priority} | ${formatIndexStatus(t.status)} |`
		})
	]

	if (!existsSync(indexPath)) {
		const initial = [
			'# Katlux Workflow — Master Task Index',
			'',
			'> Managed via `@katlux/mcp-workflow` (`katlux_workflow_task` / `katlux_workflow_inspect`).',
			'',
			'## Active Task Queue',
			'',
			...tableLines,
			''
		].join('\n')
		writeFileSync(indexPath, initial, 'utf-8')
		return
	}

	const existing = readFileSync(indexPath, 'utf-8')
	const lines = existing.split(/\r?\n/)

	let tableStart = -1
	let tableEnd = -1
	for (let i = 0; i < lines.length; i++) {
		if (/^\|\s*ID\s*\|\s*Task\s*\|/i.test(lines[i])) {
			tableStart = i
			let j = i + 1
			while (j < lines.length && lines[j].trim().startsWith('|')) {
				j++
			}
			tableEnd = j
			break
		}
	}

	if (tableStart >= 0) {
		const updated = [
			...lines.slice(0, tableStart),
			...tableLines,
			...lines.slice(tableEnd)
		].join('\n')
		writeFileSync(indexPath, updated.endsWith('\n') ? updated : `${updated}\n`, 'utf-8')
	} else {
		const trimmed = existing.trimEnd()
		const updated = `${trimmed}\n\n## Active Task Queue\n\n${tableLines.join('\n')}\n`
		writeFileSync(indexPath, updated, 'utf-8')
	}
}

/**
 * Appends or updates the milestone index inside `todo/archive/<milestone>/INDEX.md`.
 */
export function syncArchiveMilestoneIndex(root: string, milestone: string): void {
	const { archiveDir } = getTodoPaths(root)
	const safeMilestone = milestone.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^-+|-+$/g, '') || 'archive'
	const milestoneDir = resolve(archiveDir, safeMilestone)
	if (!isDescendantOf(archiveDir, milestoneDir) && milestoneDir !== archiveDir) {
		throw new Error(`Invalid milestone directory: ${milestone}`)
	}
	mkdirSync(milestoneDir, { recursive: true })

	const entries = loadArchiveEntries(root)
		.filter(e => e.milestone === safeMilestone)
		.sort((a, b) => a.numericId - b.numericId)

	const lines = [
		`# Archive Index — ${safeMilestone}`,
		'',
		'| ID | Title | Priority | Status | Criteria |',
		'| :--- | :--- | :--- | :--- | :--- |',
		...entries.map(e => {
			const fileName = posix.basename(e.relPath)
			const title = e.title.replace(/\|/g, '\\|')
			const criteria = e.totalCount > 0 ? `${e.checkedCount}/${e.totalCount}` : 'legacy'
			return `| [${e.id}](./${fileName}) | ${title} | ${e.priority || '-'} | ${e.status} | ${criteria} |`
		}),
		''
	]

	writeFileSync(resolve(milestoneDir, 'INDEX.md'), lines.join('\n'), 'utf-8')
}

