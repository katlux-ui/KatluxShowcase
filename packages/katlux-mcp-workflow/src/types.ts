export const CANONICAL_TASK_STATUSES = [
	'[ ] TODO',
	'[~] IN PROGRESS',
	'PAUSED (Feature Freeze)',
	'[x] CLOSED'
] as const

export type TCanonicalTaskStatus = (typeof CANONICAL_TASK_STATUSES)[number]

export const TASK_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const
export type TTaskPriority = (typeof TASK_PRIORITIES)[number]

export const TASK_PREFIXES = ['TASK', 'BUG', 'DEBT', 'RFC'] as const
export type TTaskPrefix = (typeof TASK_PREFIXES)[number]

export interface ITaskCriterion {
	index: number
	checked: boolean
	text: string
}

export interface ITaskExtraSection {
	heading: string
	body: string
}

export interface IParsedTask {
	id: string
	prefix: string
	numericId: number
	title: string
	filePath: string
	relPath: string
	priority: string
	type?: string
	created: string
	createdAt?: string
	updated?: string
	closedAt?: string
	tokensSpent?: number
	status: TCanonicalTaskStatus | string
	statusIsCanonical: boolean
	dependencies?: string
	milestone?: string
	component?: string
	assignee?: string
	problem: string
	scope: string
	acceptanceCriteria: ITaskCriterion[]
	extraSections: ITaskExtraSection[]
	legacyFormat: boolean
	formatIssues: string[]
	backtickPaths: string[]
}

export interface IIndexRow {
	id: string
	linkPath: string
	title: string
	priority: string
	status: string
	rawLine: number
}

export interface IArchiveEntry {
	id: string
	title: string
	status: string
	priority?: string
	milestone: string
	relPath: string
	legacyFormat: boolean
	formatIssues: string[]
	checkedCount: number
	totalCount: number
}

export interface IDoctorIssue {
	severity: 'error' | 'warning'
	code:
		| 'LEGACY_HEADER'
		| 'INVALID_STATUS'
		| 'MISSING_SECTION'
		| 'INDEX_MISSING_TASK'
		| 'INDEX_STALE_PATH'
		| 'INDEX_METADATA_MISMATCH'
		| 'DUPLICATE_ID'
		| 'STALE_FILE_REF'
		| 'UNMATCHED_BDD_STEP'
		| 'UNTESTED_TASK_FILE'
	taskId?: string
	file: string
	message: string
	repaired?: boolean
}

export interface IDoctorReport {
	healthy: boolean
	checkedActiveTasks: number
	checkedArchiveFiles: number
	issues: IDoctorIssue[]
	repairedCount: number
}

export interface IWorkflowInitArgs {
	cwd?: string
	projectName?: string
}

export interface IWorkflowTaskCriterionInput {
	text: string
	checked?: boolean
}

export interface IWorkflowCriterionUpdate {
	index?: number
	match?: string
	checked: boolean
}

export interface IWorkflowTaskArgs {
	cwd?: string
	action: 'create' | 'update' | 'transition' | 'archive'
	id?: string
	parentId?: string
	prefix?: TTaskPrefix
	title?: string
	priority?: TTaskPriority | string
	type?: string
	dependencies?: string
	problem?: string
	scope?: string | string[]
	notes?: string
	acceptanceCriteria?: Array<string | IWorkflowTaskCriterionInput>
	addCriteria?: Array<string | IWorkflowTaskCriterionInput>
	criteriaUpdates?: IWorkflowCriterionUpdate[]
	status?: TCanonicalTaskStatus | string
	milestone?: string
	component?: string
	runCheck?: boolean
	runTest?: boolean
	tokensSpent?: number
}

export interface IWorkflowTaskOptions {
	allowExec?: boolean
}

export interface IWorkflowInspectArgs {
	cwd?: string
	action: 'list' | 'get' | 'archive' | 'doctor' | 'milestones'
	id?: string
	status?: string
	priority?: string
	type?: string
	milestone?: string
	relatedTask?: string
	component?: string
	createdAfter?: string
	createdBefore?: string
	closedAfter?: string
	closedBefore?: string
	minTokens?: number
	maxTokens?: number
	sortBy?: 'id' | 'priority' | 'status' | 'milestone'
	limit?: number
	repair?: boolean
}

export type TSubsystemRole = 'primary' | 'test-companion' | 'doc-companion'

export interface ISubsystemRef {
	key: string
	label: string
	role: TSubsystemRole
}

export interface ICriterionCluster {
	criteriaIndices: number[]
	subsystems: string[]
	tokens: string[]
}

export interface IConcernAnalysisResult {
	allowed: boolean
	reasons: string[]
	referencedFiles: string[]
	primarySubsystems: ISubsystemRef[]
	clusters: ICriterionCluster[]
}


