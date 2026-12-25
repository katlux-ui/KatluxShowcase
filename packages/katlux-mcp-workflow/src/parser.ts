import { CANONICAL_TASK_STATUSES } from './constants.js'
import type {
	IParsedTask,
	ISubtaskEntry,
	ITaskCriterion,
	ITaskExtraSection,
	TCanonicalTaskStatus
} from '@katlux/mcp-workflow/types'

const TODAY_ISO = () => new Date().toISOString().slice(0, 10)

const CANONICAL_STATUS_SET = new Set<string>(CANONICAL_TASK_STATUSES)

/**
 * Maps legacy or free-form task status strings onto the 4 canonical enum values.
 * Returns `null` when a status cannot be mapped cleanly.
 */
export function normalizeTaskStatus(raw?: string | null): TCanonicalTaskStatus | null {
	if (!raw) return null
	const trimmed = raw.trim().replace(/^`+|`+$/g, '')
	if (CANONICAL_STATUS_SET.has(trimmed)) {
		return trimmed as TCanonicalTaskStatus
	}

	const upper = trimmed.toUpperCase()
	if (
		upper === 'CLOSED' ||
		upper === '[X] CLOSED' ||
		upper === 'DONE' ||
		upper === '[X] DONE' ||
		upper === 'COMPLETED' ||
		upper === 'COMPLETE' ||
		upper === 'RESOLVED' ||
		upper === 'FIXED'
	) {
		return '[x] CLOSED'
	}
	if (
		upper === 'IN PROGRESS' ||
		upper === 'IN_PROGRESS' ||
		upper === '[~] IN PROGRESS' ||
		upper === 'WIP' ||
		upper === 'ACTIVE' ||
		upper === 'STARTED'
	) {
		return '[~] IN PROGRESS'
	}
	if (
		upper.includes('PAUSED') ||
		upper.includes('FREEZE') ||
		upper === 'ON HOLD' ||
		upper === 'BLOCKED'
	) {
		return 'PAUSED (Feature Freeze)'
	}
	if (
		upper === 'TODO' ||
		upper === '[ ] TODO' ||
		upper === 'OPEN' ||
		upper === 'PLANNED' ||
		upper === 'NEW' ||
		upper === 'BACKLOG'
	) {
		return '[ ] TODO'
	}
	return null
}

/**
 * Normalizes priority values into canonical Katlux tier format (e.g. `P2 (Medium)`).
 */
export function formatCanonicalPriority(raw?: string | null): string {
	const trimmed = (raw || '').trim().replace(/^`+|`+$/g, '')
	if (!trimmed) return 'P2 (Medium)'
	const lower = trimmed.toLowerCase()
	if (lower === 'critical' || lower === 'p0' || lower === 'p0 (critical)') return 'P0 (Critical)'
	if (lower === 'high' || lower === 'p1' || lower === 'p1 (high)') return 'P1 (High)'
	if (lower === 'medium' || lower === 'p2' || lower === 'p2 (medium)') return 'P2 (Medium)'
	if (lower === 'low' || lower === 'p3' || lower === 'p3 (low)') return 'P3 (Low)'
	return trimmed
}

/**
 * Generates a URL/filename-safe kebab-case slug from a task title.
 */
export function slugifyTitle(title: string): string {
	return (
		title
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 64)
			.replace(/-+$/g, '') || 'task'
	)
}

export function extractIdParts(
	rawId: string,
	fallbackFile?: string
): { id: string; prefix: string; numericId: number; subNumericId?: number } {
	const match = (rawId || '').match(/\b(TASK|DEBT|BUG|FEAT|RFC)-(\d+)(?:-(\d+))?\b/i)
	if (match) {
		const prefix = match[1].toUpperCase()
		const num = parseInt(match[2], 10)
		const subNum = match[3] !== undefined ? parseInt(match[3], 10) : undefined
		const id =
			subNum !== undefined
				? `${prefix}-${String(num).padStart(3, '0')}-${String(subNum).padStart(2, '0')}`
				: `${prefix}-${String(num).padStart(3, '0')}`
		return {
			id,
			prefix,
			numericId: num,
			...(subNum !== undefined ? { subNumericId: subNum } : {})
		}
	}
	if (fallbackFile) {
		const fileMatch = fallbackFile.match(/\b(TASK|DEBT|BUG|FEAT|RFC)-(\d+)(?:-(\d+))?\b/i)
		if (fileMatch) {
			const prefix = fileMatch[1].toUpperCase()
			const num = parseInt(fileMatch[2], 10)
			const subNum = fileMatch[3] !== undefined ? parseInt(fileMatch[3], 10) : undefined
			const id =
				subNum !== undefined
					? `${prefix}-${String(num).padStart(3, '0')}-${String(subNum).padStart(2, '0')}`
					: `${prefix}-${String(num).padStart(3, '0')}`
			return {
				id,
				prefix,
				numericId: num,
				...(subNum !== undefined ? { subNumericId: subNum } : {})
			}
		}
	}
	return {
		id: rawId || 'TASK-000',
		prefix: 'TASK',
		numericId: 0
	}
}

function extractBacktickFilePaths(content: string): string[] {
	const found = new Set<string>()
	const regex = /`([a-zA-Z0-9_@./-]+\.(?:ts|tsx|mts|js|mjs|cjs|vue|json|scss|css|md))`/g
	let match: RegExpExecArray | null
	while ((match = regex.exec(content)) !== null) {
		const candidate = match[1]
		if (
			candidate.startsWith('packages/') ||
			candidate.startsWith('apps/') ||
			candidate.startsWith('src/') ||
			candidate.startsWith('tests/') ||
			candidate.startsWith('scripts/') ||
			candidate.startsWith('.agents/')
		) {
			found.add(candidate)
		}
	}
	return Array.from(found)
}

function parseSubtaskItems(lines: string[]): ISubtaskEntry[] {
	const items: ISubtaskEntry[] = []
	for (const line of lines) {
		const m = line.match(
			/^\s*[-*]\s+\[([ xX~])\]\s+(?:\*\*|`)?((?:TASK|DEBT|BUG|FEAT|RFC)-\d+(?:-\d+)?)(?:\*\*|`)?\s*(?:[:\-–—]\s*|\s+)(.+?)(?:\s+\(`([^`]+)`\))?\s*$/i
		)
		if (m) {
			const marker = m[1].toLowerCase()
			const rawStatus = m[4]
			const normalized = normalizeTaskStatus(rawStatus)
			const fallbackStatus: TCanonicalTaskStatus =
				marker === 'x' ? '[x] CLOSED' : marker === '~' ? '[~] IN PROGRESS' : '[ ] TODO'
			items.push({
				id: m[2].toUpperCase(),
				title: m[3].trim(),
				status: normalized || fallbackStatus
			})
		}
	}
	return items
}

function subtaskStatusCheckbox(status: string): string {
	const normalized = normalizeTaskStatus(status)
	if (normalized === '[x] CLOSED') return 'x'
	if (normalized === '[~] IN PROGRESS') return '~'
	return ' '
}

function parseChecklistItems(lines: string[]): ITaskCriterion[] {
	const items: ITaskCriterion[] = []
	for (const line of lines) {
		const m = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.+)$/)
		if (m) {
			items.push({
				index: items.length,
				checked: m[1].toLowerCase() === 'x',
				text: m[2].trim()
			})
		}
	}
	return items
}

function parseSections(body: string): {
	preamble: string
	sections: Array<{ heading: string; content: string }>
} {
	const lines = body.split(/\r?\n/)
	const sections: Array<{ heading: string; content: string }> = []
	const preambleLines: string[] = []
	let currentHeading: string | null = null
	let currentLines: string[] = []

	for (const line of lines) {
		const h2Match = line.match(/^##\s+(.+)$/)
		if (h2Match) {
			if (currentHeading !== null) {
				sections.push({ heading: currentHeading, content: currentLines.join('\n').trim() })
			} else {
				preambleLines.push(...currentLines)
			}
			currentHeading = h2Match[1].trim()
			currentLines = []
		} else {
			currentLines.push(line)
		}
	}

	if (currentHeading !== null) {
		sections.push({ heading: currentHeading, content: currentLines.join('\n').trim() })
	} else {
		preambleLines.push(...currentLines)
	}

	return {
		preamble: preambleLines.join('\n').trim(),
		sections
	}
}

/**
 * Parses a task markdown file (canonical or legacy format) into a structured object
 * and records any schema/format violations for `doctor` and `archive` reporting.
 */
export function parseTaskMarkdown(rawContent: string, filePath: string, relPath: string): IParsedTask {
	const lines = rawContent.split(/\r?\n/)
	const formatIssues: string[] = []

	// 1. Extract Title & ID from first # heading or filename
	const h1Line = lines.find(l => /^#\s+/.test(l))
	let title = ''
	let rawId = ''

	if (h1Line) {
		const h1Text = h1Line.replace(/^#\s+/, '').trim()
		const idTitleMatch = h1Text.match(/^\[?((?:TASK|DEBT|BUG|FEAT|RFC)-\d+(?:-\d+)?)\]?\s*(?:[:\-–—]\s*|\s+)(.+)$/i)
		if (idTitleMatch) {
			rawId = idTitleMatch[1]
			title = idTitleMatch[2].trim()
		} else {
			title = h1Text
		}
	} else {
		formatIssues.push('Missing top-level # <ID>: <Title> heading')
	}

	// Legacy markdown metadata tables e.g. | **ID** | DEBT-038 |
	const hasMetadataTable = /^\|\s*\*?\*?(?:ID|Task ID|Priority|Status)\*?\*?\s*\|/im.test(rawContent)
	if (hasMetadataTable) {
		formatIssues.push('Uses legacy metadata table instead of canonical **Key:** Value header')
	}

	// Extract metadata keys from both bold lines and table rows
	const extractMeta = (keys: string[], stripAllOuterBackticks = true): string | undefined => {
		for (const key of keys) {
			const boldRegex = new RegExp(`^[-*]?\\s*\\*\\*${key}\\s*:?\\*\\*\\s*:?\\s*(.+)$`, 'im')
			const bm = rawContent.match(boldRegex)
			if (bm) {
				const raw = bm[1].trim().replace(/\|$/, '').trim()
				return stripAllOuterBackticks ? raw.replace(/^`+([^`]+)`+$/, '$1').trim() : raw
			}

			const tableRegex = new RegExp(`^\\|\\s*\\*?\\*?${key}\\*?\\*?\\s*\\|\\s*([^|\\n]+)\\|`, 'im')
			const tm = rawContent.match(tableRegex)
			if (tm) {
				const raw = tm[1].trim()
				return stripAllOuterBackticks ? raw.replace(/^`+([^`]+)`+$/, '$1').trim() : raw
			}
		}
		return undefined
	}

	if (!rawId) {
		rawId = extractMeta(['ID', 'Task ID']) || ''
	}
	const { id, prefix, numericId } = extractIdParts(rawId, relPath)
	if (!title) {
		title = extractMeta(['Title']) || relPath.split('/').pop()?.replace(/\.md$/i, '') || id
	}

	const priority = formatCanonicalPriority(extractMeta(['Priority']))
	const type = extractMeta(['Type'])
	const created = extractMeta(['Created', 'Date']) || TODAY_ISO()
	const createdAt = extractMeta(['Created At', 'CreatedAt'])
	const updated = extractMeta(['Updated'])
	const closedAt = extractMeta(['Closed At', 'ClosedAt'])
	const rawTokens = extractMeta(['Tokens Spent', 'TokensSpent'])
	const tokensSpent = rawTokens !== undefined && rawTokens !== '' && !Number.isNaN(Number(rawTokens)) ? Number(rawTokens) : undefined
	const dependencies = extractMeta(['Related Tasks', 'Dependencies', 'Depends On'])
	const milestone = extractMeta(['Target Milestone', 'Milestone'])
	const component = extractMeta(['Component / Package', 'Component', 'Package'], false)
	const assignee = extractMeta(['Assignee'])
	const rawParentId = extractMeta(['Parent Task', 'Parent', 'parentId'])
	const parentId = rawParentId ? extractIdParts(rawParentId).id.toUpperCase() : undefined
	const rawStatus = extractMeta(['Status'])

	if (!rawStatus) {
		formatIssues.push('Missing **Status:** metadata field')
	}
	const normalizedStatus = normalizeTaskStatus(rawStatus)
	const statusIsCanonical = rawStatus !== undefined && CANONICAL_STATUS_SET.has(rawStatus)
	if (rawStatus && !statusIsCanonical) {
		formatIssues.push(`Non-canonical status "${rawStatus}" (expected one of ${CANONICAL_TASK_STATUSES.join(', ')})`)
	}

	const status: TCanonicalTaskStatus | string = normalizedStatus || rawStatus || '[ ] TODO'

	// Strip title and top metadata block before splitting H2 sections
	const firstH2Idx = lines.findIndex(l => /^##\s+/.test(l))
	const bodyText = firstH2Idx >= 0 ? lines.slice(firstH2Idx).join('\n') : ''
	const { sections } = parseSections(bodyText)

	let problem = ''
	let scope = ''
	let acceptanceCriteria: ITaskCriterion[] = []
	let subtasks: ISubtaskEntry[] | undefined
	const extraSections: ITaskExtraSection[] = []

	let hasProblemSection = false
	let hasScopeSection = false
	let hasAcceptanceSection = false

	for (const sec of sections) {
		const lower = sec.heading.toLowerCase()
		const normalizedHeading = lower.replace(/^\d+\.\s*/, '').trim()
		const cleanedContent = sec.content.replace(/\n---\s*$/g, '').trim()

		if (
			!hasProblemSection &&
			(normalizedHeading.startsWith('problem statement') ||
				normalizedHeading.startsWith('objective') ||
				normalizedHeading.startsWith('description') ||
				normalizedHeading === 'problem' ||
				normalizedHeading === 'overview' ||
				normalizedHeading === 'background & problem')
		) {
			problem = cleanedContent
			hasProblemSection = true
			const isCanonicalProblem =
				normalizedHeading.startsWith('problem statement') ||
				normalizedHeading.startsWith('objective') ||
				normalizedHeading.startsWith('description')
			if (!isCanonicalProblem) {
				formatIssues.push(`Section "## ${sec.heading}" should be "## 1. Objective"`)
			}
		} else if (
			!hasScopeSection &&
			(normalizedHeading === 'implementation scope' ||
				normalizedHeading.startsWith('deliverables & architecture') ||
				normalizedHeading.startsWith('scope & requirements') ||
				normalizedHeading.startsWith('requirements & scope') ||
				normalizedHeading.startsWith('proposed architecture') ||
				normalizedHeading.startsWith('technical architecture') ||
				normalizedHeading === 'proposed solution' ||
				normalizedHeading === 'technical scope' ||
				normalizedHeading === 'scope')
		) {
			scope = cleanedContent
			hasScopeSection = true
			const isCanonicalScope =
				normalizedHeading === 'implementation scope' ||
				normalizedHeading.startsWith('deliverables & architecture') ||
				normalizedHeading.startsWith('scope & requirements') ||
				normalizedHeading.startsWith('requirements & scope') ||
				normalizedHeading.startsWith('proposed architecture') ||
				normalizedHeading.startsWith('technical architecture')
			if (!isCanonicalScope) {
				formatIssues.push(`Section "## ${sec.heading}" should be "## 2. Scope & Requirements"`)
			}
		} else if (!hasAcceptanceSection && normalizedHeading === 'acceptance criteria') {
			acceptanceCriteria = parseChecklistItems(cleanedContent.split(/\r?\n/))
			hasAcceptanceSection = true
		} else if (normalizedHeading === 'subtasks') {
			const parsedSubtasks = parseSubtaskItems(cleanedContent.split(/\r?\n/))
			if (parsedSubtasks.length > 0) {
				subtasks = parsedSubtasks
			}
		} else {
			extraSections.push({ heading: sec.heading, body: cleanedContent })
		}
	}

	if (!hasProblemSection) formatIssues.push('Missing "## Problem Statement" section')
	if (!hasScopeSection) formatIssues.push('Missing "## Implementation Scope" section')
	if (!hasAcceptanceSection) {
		formatIssues.push('Missing "## Acceptance Criteria" section')
		acceptanceCriteria = parseChecklistItems(lines)
	}

	// Strip stray metadata lines in preamble if no sections existed
	if (!problem && firstH2Idx < 0) {
		const plainBody = lines
			.filter(l => !/^#\s+/.test(l) && !/^\*\*[A-Za-z ]+:\*\*/.test(l) && !/^---$/.test(l.trim()))
			.join('\n')
			.trim()
		if (plainBody) problem = plainBody
	}

	const legacyFormat = formatIssues.length > 0

	return {
		id,
		prefix,
		numericId,
		title,
		filePath,
		relPath,
		priority,
		type,
		created,
		createdAt,
		updated,
		closedAt,
		tokensSpent,
		status,
		statusIsCanonical: statusIsCanonical && Boolean(normalizedStatus),
		dependencies,
		milestone,
		component,
		assignee,
		...(parentId ? { parentId } : {}),
		...(subtasks ? { subtasks } : {}),
		problem,
		scope,
		acceptanceCriteria,
		extraSections,
		legacyFormat,
		formatIssues,
		backtickPaths: extractBacktickFilePaths(rawContent)
	}
}

/**
 * Serializes a parsed or newly created task strictly into canonical Katlux Workflow Markdown.
 */
export function serializeCanonicalTask(task: IParsedTask): string {
	const canonicalStatus = normalizeTaskStatus(task.status) || '[ ] TODO'
	const canonicalPriority = formatCanonicalPriority(task.priority)
	const metaLines: string[] = [
		`# [${task.id}] ${task.title}`,
		'',
		`- **Status**: \`${canonicalStatus}\``,
		`- **Priority**: \`${canonicalPriority}\``
	]
	if (task.milestone) metaLines.push(`- **Target Milestone**: \`${task.milestone.replace(/^`+|`+$/g, '')}\``)
	if (task.component) metaLines.push(`- **Component / Package**: ${task.component}`)
	if (task.type) metaLines.push(`- **Type**: \`${task.type}\``)
	if (task.parentId) metaLines.push(`- **Parent Task**: \`${task.parentId}\``)
	if (task.dependencies) metaLines.push(`- **Related Tasks**: ${task.dependencies}`)
	metaLines.push(`- **Assignee**: ${task.assignee || 'Unassigned'}`)
	if (task.createdAt) metaLines.push(`- **Created At**: ${task.createdAt}`)
	if (task.updated) metaLines.push(`- **Updated**: ${task.updated}`)
	if (task.closedAt) metaLines.push(`- **Closed At**: ${task.closedAt}`)
	if (task.tokensSpent !== undefined) metaLines.push(`- **Tokens Spent**: ${task.tokensSpent}`)

	const blocks: string[] = [
		metaLines.join('\n'),
		'',
		'---',
		'',
		'## 1. Objective',
		'',
		task.problem?.trim() || '_No objective provided._',
		'',
		'---',
		'',
		'## 2. Scope & Requirements',
		'',
		task.scope?.trim() || '_Implementation scope pending definition._'
	]

	let sectionNum = 3
	for (const sec of task.extraSections || []) {
		const cleanHeading = sec.heading.replace(/^\d+\.\s*/, '').trim()
		blocks.push('', '---', '', `## ${sectionNum}. ${cleanHeading}`, '', sec.body.trim())
		sectionNum++
	}

	if (task.subtasks && task.subtasks.length > 0) {
		blocks.push('', '---', '', `## ${sectionNum}. Subtasks`, '')
		for (const sub of task.subtasks) {
			const canonicalSubStatus = normalizeTaskStatus(sub.status) || '[ ] TODO'
			blocks.push(`- [${subtaskStatusCheckbox(canonicalSubStatus)}] **${sub.id}**: ${sub.title} (\`${canonicalSubStatus}\`)`)
		}
		sectionNum++
	}

	blocks.push('', '---', '', `## ${sectionNum}. Acceptance Criteria`, '')
	if (task.acceptanceCriteria.length === 0) {
		blocks.push('- [ ] Define explicit verification criteria')
	} else {
		for (const item of task.acceptanceCriteria) {
			blocks.push(`- [${item.checked ? 'x' : ' '}] ${item.text}`)
		}
	}

	return `${blocks.join('\n')}\n`
}

