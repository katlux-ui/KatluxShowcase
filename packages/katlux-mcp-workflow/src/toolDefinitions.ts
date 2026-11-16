import type { IMcpPluginTool } from '@katlux/mcp-core'
import { CANONICAL_TASK_STATUSES, TASK_PRIORITIES } from './types.js'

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
			'Schema-enforced CRUD and lifecycle manager for todo/tasks/ and todo/INDEX.md. Enforces canonical statuses and close-gate checks instead of raw markdown edits.',
		inputSchema: {
			type: 'object',
			properties: {
				cwd: { type: 'string', description: 'Optional workspace root path' },
				action: {
					type: 'string',
					enum: ['create', 'update', 'transition', 'archive'],
					description: 'Operation to perform on a task'
				},
				id: { type: 'string', description: 'Task ID (e.g. "TASK-072"). Optional for create; required for update/transition/archive.' },
				prefix: { type: 'string', enum: ['TASK', 'DEBT'], description: 'ID prefix when auto-allocating on create (default: TASK)' },
				title: { type: 'string', description: 'Task title (required on create)' },
				priority: { type: 'string', enum: [...TASK_PRIORITIES], description: 'Priority level' },
				type: { type: 'string', description: 'Task type (e.g. Feature, Refactor, Bugfix, Architecture)' },
				dependencies: { type: 'string', description: 'Comma-separated task IDs or None' },
				problem: { type: 'string', description: 'Problem statement markdown (required on create)' },
				scope: {
					oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
					description: 'Implementation scope markdown or bullet list (required on create)'
				},
				notes: { type: 'string', description: 'Optional notes section' },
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
					description: 'Archive milestone folder name (required for action="archive")'
				},
				force: {
					type: 'boolean',
					description: 'Allow archiving even if status is not [x] CLOSED'
				}
			},
			required: ['action']
		},
		annotations: {
			title: 'Manage Workflow Tasks',
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: false,
			openWorldHint: false
		}
	},
	{
		name: 'katlux_workflow_inspect',
		description:
			'Read, audit, and repair todo/tasks/, todo/archive/, and todo/INDEX.md. Supports list, get, historical archive indexing (with legacy format tagging), and doctor (+ repair: true).',
		inputSchema: {
			type: 'object',
			properties: {
				cwd: { type: 'string', description: 'Optional workspace root path' },
				action: {
					type: 'string',
					enum: ['list', 'get', 'archive', 'doctor'],
					description: 'Inspection or repair mode'
				},
				id: { type: 'string', description: 'Task ID for action="get"' },
				status: { type: 'string', description: 'Filter by status ("open", "active", or canonical status)' },
				priority: { type: 'string', description: 'Filter by priority' },
				type: { type: 'string', description: 'Filter by task type' },
				milestone: { type: 'string', description: 'Filter archive entries by milestone directory' },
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

