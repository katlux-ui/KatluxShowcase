import { WorkspaceFS, assertSafeWorkspace, type IMcpToolResult } from '@katlux/mcp-core'
import { getTodoPaths, loadActiveTasks, loadArchiveEntries, syncTodoIndex } from '../indexManager.js'
import type { IWorkflowInitArgs } from '@katlux/mcp-workflow/types'

export function handleWorkflowInit(args: IWorkflowInitArgs = {}, defaultCwd?: string): IMcpToolResult {
	try {
		const root = assertSafeWorkspace(args.cwd || defaultCwd)
		const wfs = new WorkspaceFS(root)
		const { todoDir, tasksDir, archiveDir, indexPath } = getTodoPaths(root)
		const existedBefore = wfs.exists(indexPath)

		wfs.mkdir(todoDir, { recursive: true })
		wfs.mkdir(tasksDir, { recursive: true })
		wfs.mkdir(archiveDir, { recursive: true })

		const activeTasks = loadActiveTasks(root)
		const archiveEntries = loadArchiveEntries(root)

		if (!existedBefore) {
			syncTodoIndex(root, activeTasks)
		}

		const lines = [
			existedBefore ? '## Workflow Workspace Already Initialized' : '## Workflow Workspace Initialized',
			'',
			`- **Workspace Root**: \`${root}\``,
			`- **Todo Directory**: \`todo/\` (created/verified \`todo/tasks/\`, \`todo/archive/\`, \`todo/INDEX.md\`)`,
			`- **Active Tasks**: ${activeTasks.length}`,
			`- **Archived Tasks**: ${archiveEntries.length}`,
			'',
			'Use `katlux_workflow_task` (`create`, `update`, `transition`, `archive`) and `katlux_workflow_inspect` (`list`, `get`, `milestones`, `archive`, `doctor`) to manage tasks via schema-enforced operations.',
			'',
			'Optional human CLI script (`package.json`):',
			'```json',
			'{ "scripts": { "tasks": "katlux-tasks" } }',
			'```',
			'Then run `npm run tasks`, `npm run tasks -- --milestones`, or `npm run tasks -- --id <ID>`.'
		]

		return {
			content: [{ type: 'text', text: lines.join('\n') }]
		}
	} catch (error) {
		return {
			isError: true,
			content: [{ type: 'text', text: `Workflow init failed: ${error instanceof Error ? error.message : String(error)}` }]
		}
	}
}

