import { z } from 'zod'
import type { IMcpBatchArgs, IMcpBatchCall, IInspectProjectArgs, IMcpToolResult } from '@katlux/mcp-core/types'
import { handleInspectProject, wrapUntrustedWorkspaceContent } from './inspectProject.js'
import { runWithSafeExecBatchScope } from '../utils/safeExec.js'
import {
	runWithWorkspaceIndexBatchScope,
	invalidateWorkspaceIndexBatchScope
} from '../introspection/cache.js'

const READ_ONLY_BATCH_TOOLS = new Set([
	'katlux_inspect_project',
	'katlux_query',
	'katlux_validate_code',
	'katlux_workflow_inspect'
])

export const MAX_BATCH_CALLS = 20

export const batchSchema = {
	calls: z
		.array(
			z.object({
				tool: z.string().min(1),
				args: z.record(z.string(), z.unknown())
			})
		)
		.min(1)
		.max(MAX_BATCH_CALLS)
		.describe(`Array of tool invocation requests to execute in a single round-trip (max ${MAX_BATCH_CALLS} calls)`)
}

export interface IBatchCallResult {
	tool: string
	status: 'success' | 'error'
	data?: unknown
	error?: string
}

export type TBatchToolDispatcher = (
	tool: string,
	args: Record<string, unknown>
) => Promise<IMcpToolResult> | IMcpToolResult

export function buildBatchInputSchema(availableToolNames: string[]): Record<string, unknown> {
	return {
		type: 'object',
		properties: {
			calls: {
				type: 'array',
				minItems: 1,
				maxItems: MAX_BATCH_CALLS,
				description: `List of tool calls to execute sequentially in memory across Core and installed plugins (max ${MAX_BATCH_CALLS} calls per batch)`,
				items: {
					type: 'object',
					properties: {
						tool: {
							type: 'string',
							...(availableToolNames.length > 0 ? { enum: availableToolNames } : {}),
							description: 'Target tool name to invoke'
						},
						args: {
							type: 'object',
							description: 'Arguments payload for the target tool'
						}
					},
					required: ['tool', 'args']
				}
			}
		},
		required: ['calls']
	}
}

export async function executeBatchCalls(
	calls: IMcpBatchCall[],
	dispatcher?: TBatchToolDispatcher
): Promise<IMcpToolResult> {
	if (calls.length > MAX_BATCH_CALLS) {
		return {
			isError: true,
			content: [
				{
					type: 'text',
					text: `Batch limit exceeded: at most ${MAX_BATCH_CALLS} calls are allowed per katlux_batch invocation (received ${calls.length}).`
				}
			]
		}
	}

	return await runWithSafeExecBatchScope(() =>
		runWithWorkspaceIndexBatchScope(async () => {
			const results: IBatchCallResult[] = []
			let hasUntrustedWorkspaceContent = false

			for (const call of calls) {
				const tool = call.tool
				const toolArgs = call.args || {}

				try {
					let response: IMcpToolResult | null = null

					if (dispatcher) {
						response = await dispatcher(tool, toolArgs)
					} else if (tool === 'katlux_inspect_project') {
						response = await handleInspectProject(toolArgs as unknown as IInspectProjectArgs)
					} else {
						throw new Error(`Unsupported tool in batch: "${tool}"`)
					}

					const isUntrustedSubCall = Boolean(response.content?.some(c => c._meta?.untrustedWorkspaceContent === true))
					if (isUntrustedSubCall) {
						hasUntrustedWorkspaceContent = true
					}

					if (!response.isError && !READ_ONLY_BATCH_TOOLS.has(tool)) {
						const cwdArg = typeof toolArgs.cwd === 'string' ? toolArgs.cwd : undefined
						invalidateWorkspaceIndexBatchScope(cwdArg)
					}

				const textPayload = response.content?.[0]?.text || ''
				if (response.isError) {
					const safeErrorText =
						isUntrustedSubCall && !/<untrusted-workspace-content\b/i.test(textPayload)
							? wrapUntrustedWorkspaceContent(textPayload)
							: textPayload
					results.push({
						tool,
						status: 'error',
						error: safeErrorText
					})
				} else {
					try {
						results.push({
							tool,
							status: 'success',
							data: JSON.parse(textPayload)
						})
					} catch {
						const safeTextData =
							isUntrustedSubCall && !/<untrusted-workspace-content\b/i.test(textPayload)
								? wrapUntrustedWorkspaceContent(textPayload)
								: textPayload
						results.push({
							tool,
							status: 'success',
							data: safeTextData
						})
					}
				}
			} catch (err: unknown) {
				results.push({
					tool,
					status: 'error',
					error: err instanceof Error ? err.message : String(err)
				})
			}
		}

		const summary = {
			total: results.length,
			successful: results.filter(r => r.status === 'success').length,
			failed: results.filter(r => r.status === 'error').length,
			results
		}

		return {
			content: [
				{
					type: 'text',
					text: JSON.stringify(summary, null, 2),
					...(hasUntrustedWorkspaceContent
						? {
								annotations: { audience: ['assistant'] },
								_meta: { untrustedWorkspaceContent: true, contentOrigin: 'workspace' }
							}
						: {})
				}
			]
		}
		})
	)
}

export async function handleBatch(
	args: IMcpBatchArgs,
	dispatcher?: TBatchToolDispatcher
): Promise<IMcpToolResult> {
	if (!args.calls || !Array.isArray(args.calls) || args.calls.length === 0) {
		return {
			isError: true,
			content: [
				{
					type: 'text',
					text: 'Invalid batch request: "calls" must be a non-empty array of { tool, args } objects.'
				}
			]
		}
	}

	if (args.calls.length > MAX_BATCH_CALLS) {
		return {
			isError: true,
			content: [
				{
					type: 'text',
					text: `Batch limit exceeded: at most ${MAX_BATCH_CALLS} calls are allowed per katlux_batch invocation (received ${args.calls.length}).`
				}
			]
		}
	}

	return await executeBatchCalls(args.calls, dispatcher)
}

