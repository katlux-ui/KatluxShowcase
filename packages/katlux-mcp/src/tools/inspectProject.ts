/**
 * Project introspection and architectural inspection tool (katlux_inspect_project).
 * Delivers compact structural maps, bidirectional dependency graphs, and token-efficient slices.
 *
 * Delegates scope execution to modular handlers in `./inspectProject/`.
 */

import { z } from 'zod'
import { assertInspectableRoot } from '../utils/pathConfinement.js'
import { getOrSyncWorkspaceIndex } from '../introspection/cache.js'
import { MAX_TEXT_CHARS, truncateAtLineBoundary } from './inspectProject/formatting.js'
import { runGit, getGitHistory } from './inspectProject/git.js'
import { handleOverview, handleStats } from './inspectProject/overviewAndStats.js'
import { handleComponents, handleProviders, handlePresets } from './inspectProject/componentsProvidersPresets.js'
import { handleTypes, handleDatabase } from './inspectProject/typesAndDatabase.js'
import { handleSlice } from './inspectProject/sliceScope.js'
import { handleDiff } from './inspectProject/diffScope.js'
import type { IInspectProjectArgs, IMcpToolResult } from '../types/tools.js'

export { MAX_TEXT_CHARS, truncateAtLineBoundary, runGit, getGitHistory }

export const inspectProjectSchema = {
	scope: z
		.enum(['overview', 'stats', 'components', 'providers', 'presets', 'types', 'sql', 'slice', 'diff'])
		.optional()
		.default('overview')
		.describe('Inspection scope: "overview" (default), "stats", "components", "providers", "presets", "types", "sql", "slice", or "diff"'),
	target: z
		.string()
		.optional()
		.describe('Target keyword, entity, page, component (e.g. "KDatatable"), CSS class/token, route, relative path, or git ref/range ("staged", "HEAD~1", "main..HEAD", "log:5", or symbol/file filter) for "diff". Required for "slice".'),
	includeCode: z
		.boolean()
		.optional()
		.default(false)
		.describe('If true (with target), includes exact source code snippet with line numbers (redacting sensitive keys). Default: false.'),
	includeGit: z
		.boolean()
		.optional()
		.default(false)
		.describe('If true (with target), runs on-demand git log for matched files and lists linked issue keys or task annotations. Default: false.'),
	limit: z
		.number()
		.optional()
		.describe('Max items before truncation (bounded by ~800 tokens cap)'),
	offset: z
		.number()
		.optional()
		.default(0)
		.describe('Pagination offset index for list scopes (default: 0)'),
	format: z
		.enum(['text', 'json'])
		.optional()
		.default('text')
		.describe('Output format: "text" (default compact lossless text) or "json"'),
	cwd: z
		.string()
		.optional()
		.describe('Project root directory (defaults to process.cwd())')
}

/**
 * Main handler for katlux_inspect_project tool.
 */
export async function handleInspectProject(args: IInspectProjectArgs): Promise<IMcpToolResult> {
	try {
		const root = assertInspectableRoot(args.cwd || process.cwd())
		const index = await getOrSyncWorkspaceIndex(root)

		const scope = args.scope || 'overview'
		const format = args.format || 'text'
		const limit = args.limit ?? 30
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
			case 'providers':
				textOutput = handleProviders(index, args.target, limit, offset, format)
				break
			case 'presets':
				textOutput = handlePresets(index, args.target, limit, offset, format)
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
						content: [
							{
								type: 'text' as const,
								text: diffRes.text
							}
						]
					}
				}
				textOutput = diffRes.text
				break
			}
			default:
				throw new Error(`Unsupported inspection scope: "${scope}"`)
		}

		const budget = args.includeCode ? 5000 : MAX_TEXT_CHARS
		if (format === 'text' && textOutput.length > budget) {
			const targetHint = args.target
				? `a more specific symbol/provider target (current target="${args.target}") or limit`
				: (args.offset !== undefined ? `pass offset=${offset + limit}` : 'a narrower target')
			textOutput = truncateAtLineBoundary(textOutput, budget, `narrow with ${targetHint}`)
		}

		return {
			content: [
				{
					type: 'text' as const,
					text: textOutput,
					annotations: {
						audience: ['assistant']
					},
					_meta: {
						untrustedWorkspaceContent: true,
						contentOrigin: 'workspace',
						includesSourceCode: Boolean(args.includeCode) && (scope === 'slice' || scope === 'diff')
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
