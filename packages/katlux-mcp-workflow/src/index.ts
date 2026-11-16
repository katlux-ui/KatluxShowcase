import type { IMcpHostContext, IMcpPlugin, IMcpToolResult } from '@katlux/mcp-core'
import pkg from '../package.json' with { type: 'json' }
import { handleWorkflowInit } from './tools/workflowInit.js'
import { handleWorkflowTask } from './tools/workflowTask.js'
import { handleWorkflowInspect } from './tools/workflowInspect.js'
import { WORKFLOW_PLUGIN_TOOLS } from './toolDefinitions.js'
import type { IWorkflowInitArgs, IWorkflowInspectArgs, IWorkflowTaskArgs } from './types.js'

export async function dispatchWorkflowTool(
	name: string,
	args: Record<string, unknown>,
	ctx?: IMcpHostContext
): Promise<IMcpToolResult | null> {
	switch (name) {
		case 'katlux_workflow_init':
			return handleWorkflowInit(args as unknown as IWorkflowInitArgs, ctx?.cwd)
		case 'katlux_workflow_task':
			return handleWorkflowTask(args as unknown as IWorkflowTaskArgs, ctx?.cwd)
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
		getTools: () => WORKFLOW_PLUGIN_TOOLS,
		handleTool: (name, args, ctx) => dispatchWorkflowTool(name, args, ctx),
		getGuidance: () => [
			'Task & Workflow Management (@katlux/mcp-workflow active): Never write_file/edit_file todo/** directly; always use katlux_workflow_init, katlux_workflow_task, and katlux_workflow_inspect.'
		]
	}
}

export const createPlugin = createKatluxWorkflowPlugin
export default createKatluxWorkflowPlugin

export * from './types.js'
export * from './parser.js'
export * from './indexManager.js'
export { handleWorkflowInit } from './tools/workflowInit.js'
export { handleWorkflowTask } from './tools/workflowTask.js'
export { handleWorkflowInspect } from './tools/workflowInspect.js'
export { WORKFLOW_PLUGIN_TOOLS } from './toolDefinitions.js'

