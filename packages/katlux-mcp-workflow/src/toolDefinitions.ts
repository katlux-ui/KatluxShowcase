import { resolveMcpMode, type IMcpPluginTool, type TMcpMode } from '@katlux/mcp-core'
import { CANONICAL_TASK_STATUSES, TASK_PRIORITIES } from './constants.js'

export const WORKFLOW_PLUGIN_TOOLS: IMcpPluginTool[] = [
	{
		name: 'katlux_workflow_init',
		description:
			'Idempotently initializes todo/tasks/, todo/archive/, and todo/INDEX.md inside the workspace without overwriting existing tasks.',
		inputSchema: {
			type: 'object',
			properties: {
				cwd: {
					type: 'string',
					description: 'Optional workspace root path (defaults to current MCP workspace root)'
				},
				projectName: {
					type: 'string',
					description: 'Optional project name for initial INDEX header'
				}
			}
		},
		annotations: {
			title: 'Initialize Workflow Workspace',
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false
		}
	},
	{
		name: 'katlux_workflow_task',
		description:
			'Schema-enforced CRUD and lifecycle manager for todo/tasks/ and todo/INDEX.md. Enforces canonical statuses and close-gate checks instead of raw markdown edits. To apply criteriaUpdates/notes/tokensSpent and change status in one atomic call, pass them together with action="update" or action="transition" (no separate update + transition calls needed).',
		inputSchema: {
			type: 'object',
			properties: {
				cwd: { type: 'string', description: 'Optional workspace root path' },
				action: {
					type: 'string',
					enum: ['create', 'update', 'transition', 'archive'],
					description: 'Operation to perform on a task ("update" and "transition" both accept criteriaUpdates, notes, tokensSpent, and status for single-call closeout)'
				},
				id: { type: 'string', description: 'Task ID (e.g. "TASK-072" or "TASK-072-01") for existing tasks. Forbidden on action="create" (auto-generated); required for update/transition/archive.' },
				parentId: { type: 'string', description: 'Optional parent task ID (e.g. "TASK-072") on action="create" to allocate a subtask ID like "TASK-072-01".' },
				prefix: { type: 'string', enum: ['TASK', 'BUG', 'DEBT', 'RFC'], description: 'ID prefix when auto-allocating on create (default: TASK)' },
				title: { type: 'string', description: 'Task title (required on create)' },
				priority: { type: 'string', enum: [...TASK_PRIORITIES], description: 'Priority level' },
				type: { type: 'string', description: 'Task type (e.g. Feature, Refactor, Bugfix, Architecture)' },
				dependencies: { type: 'string', description: 'Comma-separated task IDs or None' },
				problem: { type: 'string', description: 'Problem statement markdown (required on create)' },
				scope: {
					oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
					description: 'Implementation scope markdown or bullet list (required on create)'
				},
				notes: { type: 'string', description: 'Optional notes section (required when closing a task with --allow-exec disabled to record verification commands and results or an explicit waiver)' },
				acceptanceCriteria: {
					type: 'array',
					description: 'Checklist items required on create',
					items: {
						oneOf: [
							{ type: 'string' },
							{
								type: 'object',
								properties: { text: { type: 'string' }, checked: { type: 'boolean' } },
								required: ['text']
							}
						]
					}
				},
				addCriteria: {
					type: 'array',
					description: 'Additional acceptance criteria to append during update',
					items: {
						oneOf: [
							{ type: 'string' },
							{
								type: 'object',
								properties: { text: { type: 'string' }, checked: { type: 'boolean' } },
								required: ['text']
							}
						]
					}
				},
				criteriaUpdates: {
					type: 'array',
					description: 'Toggle acceptance criteria by 0-based index or case-insensitive substring match',
					items: {
						type: 'object',
						properties: {
							index: { type: 'number' },
							match: { type: 'string' },
							checked: { type: 'boolean' }
						},
						required: ['checked']
					}
				},
				status: {
					type: 'string',
					enum: [...CANONICAL_TASK_STATUSES],
					description: 'Canonical task status enum'
				},
				milestone: {
					type: 'string',
					description: 'Target milestone (e.g. "v0.4.0-alpha") on create/update, or archive milestone folder name (required for action="archive")'
				},
				component: {
					type: 'string',
					description: 'Target component or package for the task (e.g. "`@katlux/mcp-core` (`packages/katlux-mcp-core/**`)")'
				},
				runCheck: {
					type: 'boolean',
					description: 'Auto-detect and run the project check script(s) from root package.json (ai:check, check, or typecheck/lint) via SafeExec (requires --allow-exec or KATLUX_MCP_ALLOW_EXEC=1) before closing a task'
				},
				runTest: {
					type: 'boolean',
					description: 'Auto-detect and run the project test script from root package.json (ai:test, test:unit, or test) via SafeExec (requires --allow-exec or KATLUX_MCP_ALLOW_EXEC=1) before closing a task'
				},
				tokensSpent: {
					type: 'number',
					description: 'Optional token count spent on the task, recorded on completion'
				}
			},
			required: ['action']
		},
		annotations: {
			title: 'Manage Workflow Tasks',
			readOnlyHint: false,
			destructiveHint: true,
			idempotentHint: false,
			openWorldHint: false
		}
	},
	{
		name: 'katlux_workflow_inspect',
		description:
			'Read, filter, sort, audit, and repair todo/tasks/, todo/archive/, and todo/INDEX.md. action="list" returns a compact, token-efficient summary (ID + Title only); action="milestones" summarizes active and archived task counts per milestone; use action="get" with id="<ID>" to fetch full task details, metadata, problem statement, scope, and acceptance criteria. Supports filtering by status, priority, milestone, relatedTask, component, type, and sorting via sortBy="priority" | "id" | "status" | "milestone".',
		inputSchema: {
			type: 'object',
			properties: {
				cwd: { type: 'string', description: 'Optional workspace root path' },
				action: {
					type: 'string',
					enum: ['list', 'get', 'archive', 'doctor', 'milestones'],
					description: 'Inspection or repair mode ("list" returns compact ID + Title; "milestones" summarizes milestone counts; "get" returns full single-task spec)'
				},
				id: { type: 'string', description: 'Task ID for action="get"' },
				status: {
					type: 'string',
					description: 'Filter by status (comma-separated allowed: "todo", "in-progress", "paused", "closed", "open", "active", "default", "all", or canonical status: "[ ] TODO", "[~] IN PROGRESS", "PAUSED (Feature Freeze)", "[x] CLOSED")'
				},
				priority: {
					type: 'string',
					description: 'Filter by priority tier or keyword (e.g. "P0", "P1", "P2", "P3", "Critical", "High", "Medium", "Low")'
				},
				type: { type: 'string', description: 'Filter by task type' },
				milestone: {
					type: 'string',
					description: 'Filter active (action="list") or archived (action="archive") tasks by target milestone (e.g. "v0.3.0-alpha", "v0.4.0-alpha")'
				},
				relatedTask: {
					type: 'string',
					description: 'Filter active tasks by related task or dependency ID (e.g. "TASK-071", "DEBT-038")'
				},
				component: {
					type: 'string',
					description: 'Filter active tasks by component or package name (e.g. "@katlux/toolkit", "KDatatable")'
				},
				createdAfter: {
					type: 'string',
					description: 'Filter active tasks created at or after this ISO-8601 date/timestamp'
				},
				createdBefore: {
					type: 'string',
					description: 'Filter active tasks created at or before this ISO-8601 date/timestamp'
				},
				closedAfter: {
					type: 'string',
					description: 'Filter active tasks closed at or after this ISO-8601 date/timestamp'
				},
				closedBefore: {
					type: 'string',
					description: 'Filter active tasks closed at or before this ISO-8601 date/timestamp'
				},
				minTokens: {
					type: 'number',
					description: 'Filter active tasks with tokensSpent >= minTokens'
				},
				maxTokens: {
					type: 'number',
					description: 'Filter active tasks with tokensSpent <= maxTokens'
				},
				sortBy: {
					type: 'string',
					enum: ['id', 'priority', 'status', 'milestone'],
					description: 'Sort order for action="list" (default: "id"; "priority" sorts P0/Critical -> P1/High -> P2/Medium -> P3/Low)'
				},
				limit: { type: 'number', description: 'Maximum entries returned' },
				repair: {
					type: 'boolean',
					description: 'When true on action="doctor", repairs malformed active headers, invalid statuses, missing sections, and todo/INDEX.md desyncs'
				}
			},
			required: ['action']
		},
		annotations: {
			title: 'Inspect & Audit Workflow Tasks',
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false
		}
	}
]

export const WORKFLOW_LOCAL_TOOLS: IMcpPluginTool[] = [
	{
		name: 'katlux_workflow_init',
		description: 'Initialize todo/ directory and todo/INDEX.md.',
		inputSchema: {
			type: 'object',
			properties: {
				projectName: { type: 'string', description: 'Optional project name' }
			}
		},
		annotations: {
			title: 'Initialize Workflow Workspace',
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false
		}
	},
	{
		name: 'katlux_workflow_task',
		description: 'Create, update, transition, or archive tasks in todo/. Pass criteriaUpdates and status together in action="update" or "transition" for single-call closeout.',
		inputSchema: {
			type: 'object',
			properties: {
				action: {
					type: 'string',
					enum: ['create', 'update', 'transition', 'archive'],
					description: 'Task operation ("update" and "transition" both accept criteriaUpdates and status)'
				},
				id: { type: 'string', description: 'Task ID (update/transition/archive)' },
				title: { type: 'string', description: 'Task title (create)' },
				priority: { type: 'string', enum: [...TASK_PRIORITIES], description: 'Priority' },
				problem: { type: 'string', description: 'Problem statement (create)' },
				scope: { type: 'string', description: 'Implementation scope (create)' },
				acceptanceCriteria: {
					type: 'string',
					description: 'Semicolon or newline separated criteria (create)'
				},
				criteriaUpdates: {
					type: 'string',
					description: 'Comma-separated criterion indices or text to check'
				},
				status: {
					type: 'string',
					enum: [...CANONICAL_TASK_STATUSES],
					description: 'Target status'
				},
				milestone: { type: 'string', description: 'Milestone (e.g. v0.6.0-alpha)' },
				component: { type: 'string', description: 'Target package or component' }
			},
			required: ['action']
		},
		annotations: {
			title: 'Manage Workflow Tasks',
			readOnlyHint: false,
			destructiveHint: true,
			idempotentHint: false,
			openWorldHint: false
		}
	},
	{
		name: 'katlux_workflow_inspect',
		description: 'List, read, summarize milestones, or audit tasks in todo/.',
		inputSchema: {
			type: 'object',
			properties: {
				action: {
					type: 'string',
					enum: ['list', 'get', 'archive', 'doctor', 'milestones'],
					description: 'Inspect mode'
				},
				id: { type: 'string', description: 'Task ID for action=get' },
				status: { type: 'string', description: 'Filter by status (todo, in-progress, paused, closed, open, all)' },
				priority: { type: 'string', description: 'Filter by priority' },
				milestone: { type: 'string', description: 'Filter by milestone' },
				sortBy: {
					type: 'string',
					enum: ['id', 'priority', 'status', 'milestone'],
					description: 'Sort field'
				},
				limit: { type: 'number', description: 'Max entries' }
			},
			required: ['action']
		},
		annotations: {
			title: 'Inspect & Audit Workflow Tasks',
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false
		}
	}
]

export function getWorkflowTools(mode: TMcpMode = resolveMcpMode()): IMcpPluginTool[] {
	return mode === 'local' ? WORKFLOW_LOCAL_TOOLS : WORKFLOW_PLUGIN_TOOLS
}

