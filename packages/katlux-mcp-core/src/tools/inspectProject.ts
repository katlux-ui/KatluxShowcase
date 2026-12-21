/**
 * Project introspection and architectural inspection tool (katlux_inspect_project).
 * Katlux-agnostic core scopes ('overview', 'stats', 'components', 'types', 'sql', 'slice', 'diff', 'tests')
 * plus plugin-contributed scopes (e.g. 'providers', 'presets' from `@katlux/mcp-helper`).
 */

import { z } from 'zod'
import { assertInspectableRoot } from '../utils/pathConfinement.js'
import { getOrSyncWorkspaceIndex } from '../introspection/cache.js'
import {
	INSPECT_BUDGET_PROFILES,
	MAX_CODE_TEXT_CHARS,
	MAX_TEXT_CHARS,
	getScopeCharBudget,
	resolveInspectBudgetProfile,
	truncateAtLineBoundary,
	wrapUntrustedWorkspaceContent
} from './inspectProject/formatting.js'
import { runGit, getGitHistory } from './inspectProject/git.js'
import { handleOverview, handleStats } from './inspectProject/overviewAndStats.js'
import { handleComponents } from './inspectProject/componentsProvidersPresets.js'
import { handleTypes, handleDatabase } from './inspectProject/typesAndDatabase.js'
import { handleSlice } from './inspectProject/sliceScope.js'
import { handleDiff } from './inspectProject/diffScope.js'
import { handleTests } from './inspectProject/testsScope.js'
import { handleFiles } from './inspectProject/filesScope.js'
import type { IInspectProjectArgs, IMcpToolResult, TMcpMode } from '../types/tools.js'
import type { IActivePluginInfo, IWorkspaceEnricher } from '../plugin/types.js'

export {
	INSPECT_BUDGET_PROFILES,
	MAX_CODE_TEXT_CHARS,
	MAX_TEXT_CHARS,
	getScopeCharBudget,
	resolveInspectBudgetProfile,
	truncateAtLineBoundary,
	wrapUntrustedWorkspaceContent,
	runGit,
	getGitHistory
}

export const CORE_INSPECT_SCOPES = ['overview', 'stats', 'components', 'types', 'sql', 'slice', 'diff', 'tests', 'files'] as const

export function buildInspectProjectInputSchema(
	extraScopes: string[] = [],
	mode: TMcpMode = 'standard'
): Record<string, unknown> {
	const allScopes = Array.from(new Set([...CORE_INSPECT_SCOPES, ...extraScopes]))
	if (mode === 'local') {
		return {
			type: 'object',
			properties: {
				scope: {
					type: 'string',
					enum: allScopes,
					description: `Scope (${allScopes.join('|')})`
				},
				target: {
					type: 'string',
					description: 'Symbol, path, text:<query>, or git ref'
				},
				includeCode: {
					type: 'boolean',
					description: 'Include source snippet'
				},
				limit: {
					type: 'number',
					description: 'Max items'
				}
			}
		}
	}
	return {
		type: 'object',
		properties: {
			scope: {
				type: 'string',
				enum: allScopes,
				default: 'overview',
				description: `Inspection scope: ${allScopes.map(s => `"${s}"`).join(', ')}. Default: "overview".`
			},
			target: {
				type: 'string',
				description:
					'Target keyword, entity, page, component, npm package, "package.json", "scripts", "circular", CSS class/token, route, relative path, glob/literal text query ("bin/*.mjs", "*.md", "text:<literal>", "path:<glob>", "kind:doc") for "files", git ref/range ("staged", "HEAD~1", "main..HEAD", "log:5", or symbol/file filter) for "diff", or test filter ("bdd", "steps", "steps:<kw>", "unmatched-steps", "untested", "failing", or symbol/scenario) for "tests". Required for "slice".'
			},
			includeCode: {
				type: 'boolean',
				default: false,
				description:
					'If true (with target), includes exact source code snippet with line numbers (redacting sensitive keys). Default: false.'
			},
			includeGit: {
				type: 'boolean',
				default: false,
				description:
					'If true (with target), runs on-demand git log for matched files and lists linked issue keys or task annotations. Default: false.'
			},
			limit: {
				type: 'number',
				description:
					'Max items before truncation (bounded by tiered ~900–2400 token cap; configurable via KATLUX_MCP_BUDGET=compact|balanced|max)'
			},
			offset: {
				type: 'number',
				default: 0,
				description: 'Pagination offset index for list scopes (default: 0)'
			},
			format: {
				type: 'string',
				enum: ['text', 'json'],
				default: 'text',
				description: 'Output format: "text" (default compact lossless text) or "json"'
			},
			cwd: {
				type: 'string',
				description: 'Project root directory (defaults to process.cwd())'
			}
		}
	}
}

export const inspectProjectSchema = {
	scope: z
		.string()
		.optional()
		.default('overview')
		.describe('Inspection scope ("overview", "stats", "components", "types", "sql", "slice", "diff", "tests", "files", or plugin-contributed scopes)'),
	target: z.string().optional(),
	includeCode: z.boolean().optional().default(false),
	includeGit: z.boolean().optional().default(false),
	limit: z.number().optional(),
	offset: z.number().optional().default(0),
	format: z.enum(['text', 'json']).optional().default('text'),
	cwd: z.string().optional()
}

export interface IInspectProjectContext {
	enrichers?: IWorkspaceEnricher[]
	activePlugins?: IActivePluginInfo[]
}

export async function handleInspectProject(
	args: IInspectProjectArgs,
	ctx?: IInspectProjectContext
): Promise<IMcpToolResult> {
	try {
		const root = assertInspectableRoot(args.cwd || process.cwd())
		const index = await getOrSyncWorkspaceIndex(root, {
			enrichers: ctx?.enrichers,
			activePlugins: ctx?.activePlugins
		})

		const scope = args.scope || 'overview'
		const format = args.format || 'text'
		const defaultLimit = scope === 'slice' || scope === 'tests' ? 10 : 30
		const limit = args.limit ?? defaultLimit
		const offset = args.offset ?? 0

		let textOutput = ''

		switch (scope) {
			case 'overview':
				textOutput = handleOverview(index, format)
				break
			case 'stats':
				textOutput = handleStats(index, format)
				break
			case 'components':
				textOutput = handleComponents(index, args.target, limit, offset, format)
				break
			case 'types':
				textOutput = handleTypes(index, args.target, limit, offset, format)
				break
			case 'sql':
				textOutput = handleDatabase(index, args.target, limit, offset, format)
				break
			case 'slice':
				if (!args.target) {
					return {
						isError: true,
						content: [
							{
								type: 'text' as const,
								text: 'Error: scope="slice" requires a non-empty "target" argument.'
							}
						]
					}
				}
				textOutput = handleSlice(
					index,
					args.target,
					Boolean(args.includeCode),
					Boolean(args.includeGit),
					limit,
					format
				)
				break
			case 'diff': {
				const diffRes = handleDiff(
					index,
					args.target,
					Boolean(args.includeCode),
					limit,
					format
				)
				if (diffRes.isError) {
					return {
						isError: true,
						content: [{ type: 'text' as const, text: diffRes.text }]
					}
				}
				textOutput = diffRes.text
				break
			}
			case 'tests':
				textOutput = handleTests(
					index,
					args.target,
					Boolean(args.includeCode),
					limit,
					offset,
					format
				)
				break
			case 'files':
				textOutput = handleFiles(
					index,
					args.target,
					Boolean(args.includeCode),
					limit,
					offset,
					format
				)
				break
			default: {
				let handledByPlugin: string | undefined
				for (const enricher of index.enrichers || []) {
					const res = enricher.inspectScope?.(scope, index, args)
					if (res !== undefined) {
						handledByPlugin = res
						break
					}
				}
				if (handledByPlugin === undefined) {
					throw new Error(
						`Unsupported inspection scope: "${scope}"${scope === 'providers' || scope === 'presets' ? ' (requires @katlux/mcp-helper plugin)' : ''}`
					)
				}
				textOutput = handledByPlugin
				break
			}
		}

		const budget = getScopeCharBudget(scope, Boolean(args.includeCode))
		const wrapperOverhead = '<untrusted-workspace-content>\n\n</untrusted-workspace-content>'.length
		if (format === 'text' && textOutput.length + wrapperOverhead > budget) {
			const targetHint = args.target
				? `a more specific target (current target="${args.target}") or limit`
				: (args.offset !== undefined ? `pass offset=${offset + limit}` : 'a narrower target')
			textOutput = truncateAtLineBoundary(
				textOutput,
				Math.max(100, budget - wrapperOverhead),
				`narrow with ${targetHint}`
			)
		}

		const finalOutput =
			format === 'text'
				? wrapUntrustedWorkspaceContent(textOutput)
				: textOutput

		return {
			content: [
				{
					type: 'text' as const,
					text: finalOutput,
					annotations: {
						audience: ['assistant']
					},
					_meta: {
						untrustedWorkspaceContent: true,
						contentOrigin: 'workspace',
						includesSourceCode: Boolean(args.includeCode) && (scope === 'slice' || scope === 'diff' || scope === 'tests' || scope === 'files')
					}
				}
			]
		}
	} catch (err: unknown) {
		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: `Error during project inspection: ${err instanceof Error ? err.message : String(err)}`
				}
			]
		}
	}
}

