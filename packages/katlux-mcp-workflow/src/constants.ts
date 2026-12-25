import type { TCanonicalTaskStatus, TTaskPrefix, TTaskPriority } from '@katlux/mcp-workflow/types'

export const CANONICAL_TASK_STATUSES = [
	'[ ] TODO',
	'[~] IN PROGRESS',
	'PAUSED (Feature Freeze)',
	'[x] CLOSED'
] as const satisfies readonly TCanonicalTaskStatus[]

export const TASK_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const satisfies readonly TTaskPriority[]

export const TASK_PREFIXES = ['TASK', 'BUG', 'DEBT', 'RFC'] as const satisfies readonly TTaskPrefix[]
