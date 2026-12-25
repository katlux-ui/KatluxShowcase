import { join, relative, resolve } from 'node:path'
import { createWorkspaceFS, isDescendantOf, type WorkspaceFS } from '@katlux/mcp-core'
import { extractIdParts, normalizeTaskStatus, parseTaskMarkdown } from './parser.js'
import type { IArchiveEntry, IIndexRow, IParsedTask, TTaskPrefix } from '@katlux/mcp-workflow/types'

function toPosix(p: string): string {
	return p.split('\\').join('/')
}

export function getTodoPaths(root: string) {
	const fs = createWorkspaceFS(root)
	return {
		todoDir: fs.resolveConfined('todo'),
		tasksDir: fs.resolveConfined('todo/tasks'),
		archiveDir: fs.resolveConfined('todo/archive'),
		indexPath: fs.resolveConfined('todo/INDEX.md')
	}
}

function collectMarkdownFiles(fs: WorkspaceFS, dir: string, recursive: boolean): string[] {
	if (!fs.exists(dir)) return []
	const out: string[] = []
	for (const entry of fs.readdir(dir)) {
		const full = join(dir, entry.name)
		if (entry.isDirectory()) {
			if (recursive) out.push(...collectMarkdownFiles(fs, full, true))
		} else if (entry.isFile() && entry.name.endsWith('.md')) {
			const upper = entry.name.toUpperCase()
			if (upper === 'INDEX.MD' || upper === 'README.MD') continue
			out.push(fs.resolveConfined(full))
		}
	}
	return out.sort()
}

/**
 * Loads all active tasks inside `<root>/todo/tasks/`.
 */
export function loadActiveTasks(root: string): IParsedTask[] {
	const fs = createWorkspaceFS(root)
	const { tasksDir } = getTodoPaths(root)
	return collectMarkdownFiles(fs, tasksDir, true).map(absPath => {
		const relPath = toPosix(relative(root, absPath))
		const content = fs.readFile(absPath, 'utf-8')
		return parseTaskMarkdown(content, absPath, relPath)
	})
}

/**
 * Indexes all historical tasks inside `<root>/todo/archive/**`, tagging legacy/malformed files cleanly.
 */
export function loadArchiveEntries(root: string): Array<IArchiveEntry & { numericId: number }> {
	const fs = createWorkspaceFS(root)
	const { archiveDir } = getTodoPaths(root)
	return collectMarkdownFiles(fs, archiveDir, true).map(absPath => {
		const relPath = toPosix(relative(root, absPath))
		const relFromArchive = toPosix(relative(archiveDir, absPath))
		const parts = relFromArchive.split('/')
		const milestone = parts.length > 1 ? parts[0] : 'unscoped'
		const content = fs.readFile(absPath, 'utf-8')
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
export function allocateNextTaskId(root: string, prefix: TTaskPrefix = 'TASK', parentId?: string): string {
	const active = loadActiveTasks(root)
	const archived = loadArchiveEntries(root)

	if (parentId?.trim()) {
		const parent = extractIdParts(parentId.trim())
		let maxSubNum = 0
		for (const item of [...active, ...archived]) {
			const { prefix: itemPrefix, numericId, subNumericId } = extractIdParts(item.id, item.relPath)
			if (itemPrefix === parent.prefix && numericId === parent.numericId && subNumericId !== undefined && subNumericId > maxSubNum) {
				maxSubNum = subNumericId
			}
		}
		return `${parent.prefix}-${String(parent.numericId).padStart(3, '0')}-${String(maxSubNum + 1).padStart(2, '0')}`
	}

	let maxNum = 0

	for (const item of [...active, ...archived]) {
		const { prefix: itemPrefix, numericId } = extractIdParts(item.id, item.relPath)
		if (itemPrefix === prefix && numericId > maxNum) maxNum = numericId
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
			.split(/(?<!\\)\|/)
			.slice(1, -1)
			.map(c => c.trim())
		if (cells.length < 4) continue

		const idCell = cells[0]
		if (/^\*?\(none\)\*?$/i.test(idCell) || idCell === '—' || idCell === '-') continue

		if (cells.length >= 6) {
			const cleanId = idCell.replace(/[`*[\]]/g, '').trim()
			const status = cells[1].replace(/^`+|`+$/g, '').trim()
			const specMatch = cells[5].match(/^\[([^\]]+)\]\(([^)]+)\)$/)
			const linkPath = specMatch ? specMatch[2].trim() : ''
			if (!cleanId) continue
			rows.push({
				id: cleanId,
				linkPath,
				title: cells[4],
				priority: '',
				status,
				rawLine: i + 1
			})
			continue
		}

		if (cells.length === 5) {
			const cleanId = idCell.replace(/[`*[\]]/g, '').trim()
			const specMatch = cells[4].match(/^\[([^\]]+)\]\(([^)]+)\)$/)
			const linkPath = specMatch ? specMatch[2].trim() : ''
			if (!cleanId) continue
			rows.push({
				id: cleanId,
				linkPath,
				title: cells[3],
				priority: cells[1],
				status: '',
				rawLine: i + 1
			})
			continue
		}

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
	const fs = createWorkspaceFS(root)
	const { todoDir, indexPath } = getTodoPaths(root)
	fs.mkdir(todoDir, { recursive: true })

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

	if (!fs.exists(indexPath)) {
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
		fs.writeFile(indexPath, initial, 'utf-8')
		return
	}

	const existing = fs.readFile(indexPath, 'utf-8')
	const lines = existing.split(/\r?\n/)

	// Check for canonical 6-column table: | ID | Status | Target Milestone | Component / Package | Title | Spec File |
	let sixColStart = -1
	let sixColEnd = -1
	for (let i = 0; i < lines.length; i++) {
		if (/^\|\s*ID\s*\|\s*Status\s*\|\s*Target Milestone\s*\|\s*Component\s*\/\s*Package\s*\|\s*Title\s*\|\s*Spec File\s*\|/i.test(lines[i])) {
			sixColStart = i
			let j = i + 1
			while (j < lines.length && lines[j].trim().startsWith('|')) {
				j++
			}
			sixColEnd = j
			break
		}
	}

	if (sixColStart >= 0) {
		const findSectionTableBounds = (headingPattern: RegExp, headerPattern: RegExp): { start: number; end: number } | null => {
			let headingIdx = -1
			for (let i = 0; i < lines.length; i++) {
				if (headingPattern.test(lines[i])) {
					headingIdx = i
					break
				}
			}
			if (headingIdx < 0) return null

			for (let i = headingIdx + 1; i < lines.length; i++) {
				if (/^##\s+/.test(lines[i])) break
				if (headerPattern.test(lines[i])) {
					let j = i + 1
					while (j < lines.length && lines[j].trim().startsWith('|')) {
						j++
					}
					return { start: i, end: j }
				}
			}
			return null
		}

		const fiveColHeaderPattern = /^\|\s*ID\s*\|\s*Priority\s*\|\s*Package\s*\|\s*Title\s*\|\s*Spec File\s*\|/i
		const bugsTableBounds = findSectionTableBounds(/^##\s+2\.\s+Active Bugs/i, fiveColHeaderPattern)
		const debtTableBounds = findSectionTableBounds(/^##\s+3\.\s+Active Technical Debt/i, fiveColHeaderPattern)

		const existingMetaById = new Map<string, { status: string; milestone: string; pkg: string }>()
		const collectExistingMeta = (start: number, end: number, isSixCol: boolean) => {
			for (let i = start + 2; i < end; i++) {
				const cells = lines[i]
					.trim()
					.split(/(?<!\\)\|/)
					.slice(1, -1)
					.map(c => c.trim())
				if (isSixCol && cells.length >= 6) {
					const cleanId = cells[0].replace(/[`*[\]]/g, '').trim().toUpperCase()
					if (cleanId && !/^\*?\(none\)\*?$/i.test(cleanId)) {
						existingMetaById.set(cleanId, {
							status: cells[1].replace(/^`+|`+$/g, '').trim(),
							milestone: cells[2],
							pkg: cells[3]
						})
					}
				} else if (!isSixCol && cells.length >= 5) {
					const cleanId = cells[0].replace(/[`*[\]]/g, '').trim().toUpperCase()
					if (cleanId && !/^\*?\(none\)\*?$/i.test(cleanId)) {
						existingMetaById.set(cleanId, {
							status: '',
							milestone: '',
							pkg: cells[2]
						})
					}
				}
			}
		}

		collectExistingMeta(sixColStart, sixColEnd, true)
		if (bugsTableBounds) collectExistingMeta(bugsTableBounds.start, bugsTableBounds.end, false)
		if (debtTableBounds) collectExistingMeta(debtTableBounds.start, debtTableBounds.end, false)

		const resolvePkg = (t: IParsedTask, meta?: { pkg: string }): string => {
			const existingPkg = meta?.pkg && meta.pkg !== '—' && meta.pkg !== '-' ? meta.pkg : undefined
			const shortComponent = t.component ? t.component.replace(/\s*\([^)]*\)\s*$/, '').trim() : undefined
			return existingPkg || shortComponent || '—'
		}

		const featureTasks: IParsedTask[] = []
		const bugTasks: IParsedTask[] = []
		const debtTasks: IParsedTask[] = []

		for (const t of tasks) {
			const { prefix } = extractIdParts(t.id, t.relPath)
			if (prefix === 'BUG' && bugsTableBounds) {
				bugTasks.push(t)
			} else if (prefix === 'DEBT' && debtTableBounds) {
				debtTasks.push(t)
			} else {
				featureTasks.push(t)
			}
		}

		const sixColLines: string[] = [
			'| ID | Status | Target Milestone | Component / Package | Title | Spec File |',
			'| :--- | :--- | :--- | :--- | :--- | :--- |',
			...(featureTasks.length > 0
				? featureTasks.map(t => {
						const relFromTodo = toPosix(relative(todoDir, t.filePath))
						const safeTitle = t.title.replace(/\|/g, '\\|')
						const meta = existingMetaById.get(t.id.toUpperCase())
						const existingMilestone =
							meta?.milestone && meta.milestone !== '`TBD`' && meta.milestone !== 'TBD' ? meta.milestone : undefined
						const milestone =
							existingMilestone || (t.milestone ? `\`${t.milestone.replace(/^`+|`+$/g, '')}\`` : '`TBD`')
						const pkg = resolvePkg(t, meta)
						const fileStatusNorm = normalizeTaskStatus(t.status) || t.status
						const statusNorm =
							fileStatusNorm === '[ ] TODO' && meta?.status === 'PAUSED (Feature Freeze)'
								? 'PAUSED (Feature Freeze)'
								: fileStatusNorm
						return `| \`[${t.id}]\` | \`${statusNorm}\` | ${milestone} | ${pkg} | ${safeTitle} | [${t.id}](${relFromTodo}) |`
					})
				: ['| *(None)* | — | — | — | — | — |'])
		]

		const buildFiveColLines = (sectionTasks: IParsedTask[]): string[] => [
			'| ID | Priority | Package | Title | Spec File |',
			'| :--- | :--- | :--- | :--- | :--- |',
			...(sectionTasks.length > 0
				? sectionTasks.map(t => {
						const relFromTodo = toPosix(relative(todoDir, t.filePath))
						const safeTitle = t.title.replace(/\|/g, '\\|')
						const meta = existingMetaById.get(t.id.toUpperCase())
						const pkg = resolvePkg(t, meta)
						return `| \`[${t.id}]\` | ${t.priority} | ${pkg} | ${safeTitle} | [${t.id}](${relFromTodo}) |`
					})
				: ['| *(None)* | — | — | — | — |'])
		]

		const replacements: Array<{ start: number; end: number; lines: string[] }> = [
			{ start: sixColStart, end: sixColEnd, lines: sixColLines }
		]
		if (bugsTableBounds) {
			replacements.push({ start: bugsTableBounds.start, end: bugsTableBounds.end, lines: buildFiveColLines(bugTasks) })
		}
		if (debtTableBounds) {
			replacements.push({ start: debtTableBounds.start, end: debtTableBounds.end, lines: buildFiveColLines(debtTasks) })
		}

		// Apply replacements from bottom to top so earlier line indices remain valid.
		replacements.sort((a, b) => b.start - a.start)
		const resultLines = [...lines]
		for (const rep of replacements) {
			resultLines.splice(rep.start, rep.end - rep.start, ...rep.lines)
		}

		const updated = resultLines.join('\n')
		fs.writeFile(indexPath, updated.endsWith('\n') ? updated : `${updated}\n`, 'utf-8')
		return
	}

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
		fs.writeFile(indexPath, updated.endsWith('\n') ? updated : `${updated}\n`, 'utf-8')
	} else {
		const trimmed = existing.trimEnd()
		const updated = `${trimmed}\n\n## Active Task Queue\n\n${tableLines.join('\n')}\n`
		fs.writeFile(indexPath, updated, 'utf-8')
	}
}

/**
 * Appends or updates the milestone index inside `todo/archive/<milestone>/INDEX.md`.
 */
export function syncArchiveMilestoneIndex(root: string, milestone: string): void {
	const fs = createWorkspaceFS(root)
	const { archiveDir } = getTodoPaths(root)
	const safeMilestone = milestone.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^-+|-+$/g, '') || 'archive'
	const milestoneDir = fs.resolveConfined(resolve(archiveDir, safeMilestone))
	if (!isDescendantOf(archiveDir, milestoneDir) && milestoneDir !== archiveDir) {
		throw new Error(`Invalid milestone directory: ${milestone}`)
	}
	fs.mkdir(milestoneDir, { recursive: true })

	const entries = loadArchiveEntries(root)
		.filter(e => e.milestone === safeMilestone)
		.sort((a, b) => a.numericId - b.numericId)

	const lines = [
		`# Archive Index — ${safeMilestone}`,
		'',
		'| ID | Title | Priority | Status | Criteria |',
		'| :--- | :--- | :--- | :--- | :--- |',
		...entries.map(e => {
			const relFromMilestone = toPosix(relative(milestoneDir, resolve(root, e.relPath)))
			const title = e.title.replace(/\|/g, '\\|')
			const criteria = e.totalCount > 0 ? `${e.checkedCount}/${e.totalCount}` : 'legacy'
			return `| [${e.id}](./${relFromMilestone}) | ${title} | ${e.priority || '-'} | ${e.status} | ${criteria} |`
		}),
		''
	]

	fs.writeFile(resolve(milestoneDir, 'INDEX.md'), lines.join('\n'), 'utf-8')
}

