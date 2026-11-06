import { z } from 'zod'
import type {
	IKatluxBatchArgs,
	IKatluxBatchCall,
	IGetTypeOptions,
	IGetComponentArgs,
	ILookupPropArgs,
	IGetProviderArgs,
	IGetTokensArgs,
	IListIconsArgs,
	IScaffoldComponentOptions,
	IScaffoldPresetComponentOptions,
	IScaffoldProviderOptions,
	IScaffoldOptions,
	IUnifiedScaffoldOptions,
	ICreatePresetOptions,
	IValidateCodeArgs,
	IKatluxQueryArgs,
	IInspectProjectArgs,
	IMcpToolResult
} from '../types/index.js'

import { handleQuery } from './query.js'

import { handleGetType } from './getType.js'
import { handleGetComponent } from './getComponent.js'
import { handleLookupProp } from './lookupProp.js'
import { handleGetProvider } from './getProvider.js'
import { handleGetTokens } from './getTokens.js'
import { handleListIcons } from './listIcons.js'
import { handleScaffoldComponent, handleScaffoldProvider, handleScaffold } from './scaffold.js'
import { handleScaffoldPresetComponent } from './scaffoldPresetComponent.js'
import { handleCreatePreset } from './createPreset.js'
import { handleValidateCode } from './validateCode.js'
import { handleInspectProject } from './inspectProject.js'

export const batchSchema = {
	calls: z
		.array(
			z.object({
				tool: z.enum([
					'katlux_query',
					'katlux_get_type',
					'katlux_get_component',
					'katlux_lookup_prop',
					'katlux_get_provider',
					'katlux_get_tokens',
					'katlux_list_icons',
					'katlux_scaffold_component',
					'katlux_scaffold_preset_component',
					'katlux_scaffold_provider',
					'katlux_scaffold',
					'katlux_create_preset',
					'katlux_validate_code',
					'katlux_inspect_project'
				]),
				args: z.record(z.unknown())
			})
		)
		.min(1)
		.describe('Array of tool invocation requests to execute in a single round-trip')
}

export interface IBatchCallResult {
	tool: string
	status: 'success' | 'error'
	data?: unknown
	error?: string
}

async function handleBatchAsync(calls: IKatluxBatchCall[]): Promise<IMcpToolResult> {
	const results: IBatchCallResult[] = []

	for (const call of calls) {
		const tool = call.tool
		const toolArgs = call.args || {}

		try {
			let response: { content: Array<{ type: 'text'; text: string }>; isError?: boolean }

			switch (tool) {
				case 'katlux_inspect_project':
					response = await handleInspectProject(toolArgs as unknown as IInspectProjectArgs)
					break
				case 'katlux_query':
					response = handleQuery(toolArgs as unknown as IKatluxQueryArgs)
					break
				case 'katlux_get_type':
					response = handleGetType(toolArgs as unknown as IGetTypeOptions)
					break
				case 'katlux_get_component':
					response = handleGetComponent(toolArgs as unknown as IGetComponentArgs)
					break
				case 'katlux_lookup_prop':
					response = handleLookupProp(toolArgs as unknown as ILookupPropArgs)
					break
				case 'katlux_get_provider':
					response = handleGetProvider(toolArgs as unknown as IGetProviderArgs)
					break
				case 'katlux_get_tokens':
					response = handleGetTokens(toolArgs as unknown as IGetTokensArgs)
					break
				case 'katlux_list_icons':
					response = handleListIcons(toolArgs as unknown as IListIconsArgs)
					break
				case 'katlux_scaffold_component':
					response = handleScaffoldComponent(toolArgs as unknown as IScaffoldComponentOptions)
					break
				case 'katlux_scaffold_preset_component':
					response = handleScaffoldPresetComponent(toolArgs as unknown as IScaffoldPresetComponentOptions)
					break
				case 'katlux_scaffold_provider':
					response = handleScaffoldProvider(toolArgs as unknown as IScaffoldProviderOptions)
					break
				case 'katlux_scaffold':
					response = handleScaffold(toolArgs as unknown as IUnifiedScaffoldOptions)
					break
				case 'katlux_create_preset':
					response = handleCreatePreset(toolArgs as unknown as ICreatePresetOptions)
					break
				case 'katlux_validate_code':
					response = handleValidateCode(toolArgs as unknown as IValidateCodeArgs)
					break
				default:
					results.push({
						tool,
						status: 'error',
						error: `Unsupported tool in batch: ${tool}`
					})
					continue
			}

			const rawText = response.content?.[0]?.text ?? ''

			if (response.isError) {
				results.push({
					tool,
					status: 'error',
					error: rawText
				})
			} else {
				let parsedData: unknown = rawText
				try {
					parsedData = JSON.parse(rawText)
				} catch {
					// Output was plain text/code
				}

				results.push({
					tool,
					status: 'success',
					data: parsedData
				})
			}
		} catch (err: unknown) {
			results.push({
				tool,
				status: 'error',
				error: err instanceof Error ? err.message : String(err)
			})
		}
	}

	const successful = results.filter(r => r.status === 'success').length
	const failed = results.length - successful

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(
					{
						total: results.length,
						successful,
						failed,
						results
					},
					null,
					2
				)
			}
		]
	}
}

export function handleBatch(args: IKatluxBatchArgs): IMcpToolResult
export function handleBatch(args: IKatluxBatchArgs): IMcpToolResult | Promise<IMcpToolResult> {
	const calls: IKatluxBatchCall[] = Array.isArray(args.calls) ? args.calls : []

	// If any call requires async (katlux_inspect_project), run async
	if (calls.some(c => c.tool === 'katlux_inspect_project')) {
		return handleBatchAsync(calls)
	}

	const results: IBatchCallResult[] = []

	for (const call of calls) {
		const tool = call.tool
		const toolArgs = call.args || {}

		try {
			let response: { content: Array<{ type: 'text'; text: string }>; isError?: boolean }

			switch (tool) {
				case 'katlux_query':
					response = handleQuery(toolArgs as unknown as IKatluxQueryArgs)
					break
				case 'katlux_get_type':
					response = handleGetType(toolArgs as unknown as IGetTypeOptions)
					break
				case 'katlux_get_component':
					response = handleGetComponent(toolArgs as unknown as IGetComponentArgs)
					break
				case 'katlux_lookup_prop':
					response = handleLookupProp(toolArgs as unknown as ILookupPropArgs)
					break
				case 'katlux_get_provider':
					response = handleGetProvider(toolArgs as unknown as IGetProviderArgs)
					break
				case 'katlux_get_tokens':
					response = handleGetTokens(toolArgs as unknown as IGetTokensArgs)
					break
				case 'katlux_list_icons':
					response = handleListIcons(toolArgs as unknown as IListIconsArgs)
					break
				case 'katlux_scaffold_component':
					response = handleScaffoldComponent(toolArgs as unknown as IScaffoldComponentOptions)
					break
				case 'katlux_scaffold_preset_component':
					response = handleScaffoldPresetComponent(toolArgs as unknown as IScaffoldPresetComponentOptions)
					break
				case 'katlux_scaffold_provider':
					response = handleScaffoldProvider(toolArgs as unknown as IScaffoldProviderOptions)
					break
				case 'katlux_scaffold':
					response = handleScaffold(toolArgs as unknown as IUnifiedScaffoldOptions)
					break
				case 'katlux_create_preset':
					response = handleCreatePreset(toolArgs as unknown as ICreatePresetOptions)
					break
				case 'katlux_validate_code':
					response = handleValidateCode(toolArgs as unknown as IValidateCodeArgs)
					break
				default:
					results.push({
						tool,
						status: 'error',
						error: `Unsupported tool in batch: ${tool}`
					})
					continue
			}

			const rawText = response.content?.[0]?.text ?? ''

			if (response.isError) {
				results.push({
					tool,
					status: 'error',
					error: rawText
				})
			} else {
				let parsedData: unknown = rawText
				try {
					parsedData = JSON.parse(rawText)
				} catch {
					// Output was plain text/code (e.g. scaffold template)
				}

				results.push({
					tool,
					status: 'success',
					data: parsedData
				})
			}
		} catch (err: unknown) {
			results.push({
				tool,
				status: 'error',
				error: err instanceof Error ? err.message : String(err)
			})
		}
	}

	const successful = results.filter(r => r.status === 'success').length
	const failed = results.length - successful

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(
					{
						total: results.length,
						successful,
						failed,
						results
					},
					null,
					2
				)
			}
		]
	}
}
