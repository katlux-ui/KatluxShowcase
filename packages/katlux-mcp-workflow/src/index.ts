import type { IMcpHostContext, IMcpPlugin, IMcpToolResult } from '@katlux/mcp-core'
import pkg from '../package.json' with { type: 'json' }
import { handleWorkflowInit } from './tools/workflowInit.js'
import { handleWorkflowTask } from './tools/workflowTask.js'
import { handleWorkflowInspect } from './tools/workflowInspect.js'
import { getWorkflowTools } from './toolDefinitions.js'
import type { IWorkflowInitArgs, IWorkflowInspectArgs, IWorkflowTaskArgs } from '@katlux/mcp-workflow/types'

export async function dispatchWorkflowTool(
	name: string,
	args: Record<string, unknown>,
	ctx?: IMcpHostContext
): Promise<IMcpToolResult | null> {
	switch (name) {
		case 'katlux_workflow_init':
			return handleWorkflowInit(args as unknown as IWorkflowInitArgs, ctx?.cwd)
		case 'katlux_workflow_task':
			return handleWorkflowTask(args as unknown as IWorkflowTaskArgs, ctx?.cwd, { allowExec: ctx?.allowExec })
		case 'katlux_workflow_inspect':
			return await handleWorkflowInspect(args as unknown as IWorkflowInspectArgs, ctx?.cwd, ctx)
		default:
			return null
	}
}

export function createKatluxWorkflowPlugin(): IMcpPlugin {
	return {
		id: 'workflow',
		name: '@katlux/mcp-workflow',
		version: pkg.version,
		description: 'Katlux-agnostic schema-enforced AI task & workflow plugin',
		isActiveForWorkspace: () => true,
		getTools: (ctx) => getWorkflowTools(ctx?.mode),
		handleTool: (name, args, ctx) => dispatchWorkflowTool(name, args, ctx),
		getGuidance: () => [
			'Task & Workflow Management (@katlux/mcp-workflow active): Never read/write/edit todo/** directly. Use katlux_workflow_inspect(action="list", status/priority/milestone/relatedTask/component, sortBy="priority"|"id"|"milestone") for a compact ID+Title list, action="milestones" for milestone counts, action="get" with id="<ID>" for full single-task details, and katlux_workflow_task for create/update/transition/archive. Humans can view tasks via the katlux-tasks CLI (e.g. npm run tasks).'
		]
	}
}

export const createPlugin = createKatluxWorkflowPlugin
export default createKatluxWorkflowPlugin

export type * from '@katlux/mcp-workflow/types'
export * from './constants.js'
export * from './parser.js'
export * from './indexManager.js'
export * from './migrate.js'
export * from './concernGate.js'
export { handleWorkflowInit } from './tools/workflowInit.js'
export { handleWorkflowTask, WorkflowTaskSchema } from './tools/workflowTask.js'
export {
	handleWorkflowInspect,
	getPriorityRank,
	matchesPriorityFilter,
	matchesStatusFilter,
	loadNormalizedActiveTasks,
	summarizeMilestones
} from './tools/workflowInspect.js'
export { WORKFLOW_PLUGIN_TOOLS, WORKFLOW_LOCAL_TOOLS, getWorkflowTools } from './toolDefinitions.js'

