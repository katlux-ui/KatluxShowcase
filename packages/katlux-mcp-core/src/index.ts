import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import pkg from '../package.json' with { type: 'json' }

import { getOrSyncWorkspaceIndex, clearWorkspaceIndexCache, schedulePrewarm } from './introspection/cache.js'
import { buildInspectProjectInputSchema, handleInspectProject } from './tools/inspectProject.js'
import { buildBatchInputSchema, handleBatch } from './tools/batch.js'
import {
	loadExplicitPlugins,
	loadServerPlugins,
	parsePluginCliArgs,
	resolvePluginStates,
	type IResolvedPluginsState
} from './plugin/loader.js'
import {
	flattenToolForLocalMode,
	resolveMcpMode,
	runWithMcpMode
} from './mode.js'
import { pinServerRoot } from './utils/pathConfinement.js'
import { parseBooleanCliFlag, resolveBooleanEnvFlag } from './utils/cliFlags.js'
import { parseAllowExecCliFlag, resolveAllowExecEnv } from './utils/safeExec.js'
import type {
	IActivePluginInfo,
	IInspectProjectArgs,
	IMcpBatchArgs,
	IMcpHostContext,
	IMcpPlugin,
	IMcpPluginTool,
	IMcpToolResult,
	TMcpMode
} from '@katlux/mcp-core/types'

/**
 * Resolves the opt-in startup workspace prewarm flag from `KATLUX_MCP_PREWARM` (default: `false`).
 */
export function resolvePrewarmEnv(rawValue: string | undefined = process.env.KATLUX_MCP_PREWARM): boolean {
	return resolveBooleanEnvFlag(rawValue)
}

/**
 * Parses `--prewarm` / `--prewarm=<bool>` from CLI arguments (stopping at `--`).
 * Returns `undefined` when the flag is not explicitly provided.
 */
export function parsePrewarmCliFlag(argv: readonly string[]): boolean | undefined {
	return parseBooleanCliFlag(argv, 'prewarm')
}

export interface ICreateServerOptions {
	cwd?: string
	plugins?: IMcpPlugin[]
	pluginSpecifiers?: string[]
	serverPackageRoot?: string
	argv?: string[]
	disableAutoDiscovery?: boolean
	instructions?: string
	mode?: TMcpMode
	allowExec?: boolean
	prewarm?: boolean
	transport?: Parameters<Server['connect']>[0]
}

function buildServerInstructions(state?: IResolvedPluginsState, mode: TMcpMode = 'standard'): string {
	if (mode === 'local') {
		const activeIds = new Set(state?.pluginInfos.filter(p => p.active).map(p => p.id) || [])
		const parts = ['Call katlux_inspect_project before grep/read. Never read node_modules.']
		if (activeIds.has('helper')) {
			parts.push('Use katlux_query, katlux_scaffold, katlux_validate_code for Katlux UI.')
		}
		if (activeIds.has('workflow')) {
			parts.push('Use katlux_workflow_inspect and katlux_workflow_task for todo/**.')
		}
		return parts.join(' ')
	}
	const coreLine = 'Use katlux_inspect_project and katlux_batch before running grep/find or reading large files.'
	if (!state) return coreLine
	const pluginLines = state.pluginInfos
		.filter(p => p.active)
		.flatMap(p => p.guidance || [])
	return [coreLine, ...pluginLines].join('\n')
}

function createHostContext(
	rootCwd: string,
	activeInfos: IActivePluginInfo[],
	activeEnrichers: IResolvedPluginsState['activeEnrichers'],
	mode: TMcpMode = 'standard',
	allowExec: boolean = false
): IMcpHostContext {
	return {
		cwd: rootCwd,
		mode,
		allowExec,
		activePlugins: activeInfos,
		getWorkspaceIndex: (targetRoot?: string) =>
			getOrSyncWorkspaceIndex(targetRoot || rootCwd, {
				enrichers: activeEnrichers,
				activePlugins: activeInfos
			}),
		clearWorkspaceIndexCache
	}
}

export function createServer(options: ICreateServerOptions = {}) {
	const rootCwd = options.cwd || process.cwd()
	pinServerRoot(rootCwd)
	const getEffectiveMode = (): TMcpMode => options.mode ?? resolveMcpMode(process.env.KATLUX_MCP_MODE)
	const getEffectiveAllowExec = (): boolean =>
		options.allowExec ??
		parseAllowExecCliFlag(options.argv ?? []) ??
		resolveAllowExecEnv(process.env.KATLUX_MCP_ALLOW_EXEC)
	const initialMode = getEffectiveMode()

	const buildHostContext = (activeInfos: IActivePluginInfo[], activeEnrichers: IResolvedPluginsState['activeEnrichers']): IMcpHostContext =>
		createHostContext(rootCwd, activeInfos, activeEnrichers, getEffectiveMode(), getEffectiveAllowExec())

	let resolvedPromise: Promise<IResolvedPluginsState> | null = null

	const ensurePluginsResolved = async (): Promise<IResolvedPluginsState> => {
		const explicitSpecifiers = options.pluginSpecifiers || []
		if (options.plugins && explicitSpecifiers.length === 0) {
			return resolvePluginStates(options.plugins, rootCwd, infos => buildHostContext(infos, []))
		}
		if (!resolvedPromise) {
			resolvedPromise = (async () => {
				if (options.plugins) {
					const extra = await loadExplicitPlugins(explicitSpecifiers, {
						baseDir: rootCwd,
						serverPackageRoot: options.serverPackageRoot
					})
					return resolvePluginStates([...options.plugins, ...extra], rootCwd, infos =>
						buildHostContext(infos, [])
					)
				}
				const loaded = await loadServerPlugins({
					pluginSpecifiers: explicitSpecifiers,
					baseDir: rootCwd,
					serverPackageRoot: options.serverPackageRoot,
					disableAutoDiscovery: options.disableAutoDiscovery
				})
				return resolvePluginStates(loaded, rootCwd, infos => buildHostContext(infos, []))
			})()
		}
		return resolvedPromise
	}

	const initialInstructions =
		options.instructions ??
		(options.plugins
			? buildServerInstructions(
					resolvePluginStates(options.plugins, rootCwd, infos => buildHostContext(infos, [])),
					initialMode
				)
			: buildServerInstructions(undefined, initialMode))

	const server = new Server(
		{
			name: 'katlux-mcp-core',
			version: pkg.version
		},
		{
			capabilities: {
				tools: {}
			},
			instructions: initialInstructions
		}
	)

	const dispatchTool = async (
		state: IResolvedPluginsState,
		name: string,
		args: Record<string, unknown>
	): Promise<IMcpToolResult> => {
		const hostCtx = buildHostContext(state.pluginInfos, state.activeEnrichers)

		if (name === 'katlux_inspect_project') {
			const inspectArgs = { ...(args as unknown as IInspectProjectArgs) }
			if (!inspectArgs.cwd) {
				inspectArgs.cwd = hostCtx.cwd
			}
			return await handleInspectProject(inspectArgs, {
				enrichers: state.activeEnrichers,
				activePlugins: state.pluginInfos
			})
		}

		if (name === 'katlux_batch') {
			return await handleBatch(args as unknown as IMcpBatchArgs, async (subTool, subArgs) => {
				if (subTool === 'katlux_batch') {
					return {
						isError: true,
						content: [{ type: 'text', text: 'Nested katlux_batch calls are not allowed.' }]
					}
				}
				return await dispatchTool(state, subTool, subArgs)
			})
		}

		for (const plugin of state.activePlugins) {
			if (plugin.handleTool) {
				const res = await plugin.handleTool(name, args, hostCtx)
				if (res !== null) return res
			}
		}

		throw new Error(`Unknown tool: ${name}`)
	}

	server.setRequestHandler(ListToolsRequestSchema, async () => {
		const mode = getEffectiveMode()
		const state = await ensurePluginsResolved()
		const hostCtx = buildHostContext(state.pluginInfos, state.activeEnrichers)

		const contributedScopes: string[] = []
		const pluginTools: IMcpPluginTool[] = []

		for (const plugin of state.activePlugins) {
			if (plugin.enricher?.contributedScopes) {
				contributedScopes.push(...plugin.enricher.contributedScopes)
			}
			if (plugin.getTools) {
				pluginTools.push(...plugin.getTools(hostCtx))
			}
		}

		const batchToolNames = [
			'katlux_inspect_project',
			...pluginTools.map(t => t.name)
		]

		const activePluginSummary = ['core', ...state.activePlugins.map(p => p.id)].join(', ')

		if (mode === 'local') {
			const flatPluginTools = pluginTools.map(flattenToolForLocalMode)
			return {
				tools: [
					...flatPluginTools,
					{
						name: 'katlux_inspect_project',
						description: 'Inspect codebase symbols, files, diffs, tests, or SQL.',
						inputSchema: buildInspectProjectInputSchema(contributedScopes, 'local'),
						annotations: {
							title: 'Inspect Project Architecture',
							readOnlyHint: true,
							destructiveHint: false,
							idempotentHint: true,
							openWorldHint: false
						}
					}
				]
			}
		}

		return {
			tools: [
				...pluginTools,
				{
					name: 'katlux_batch',
					description:
						`Executes multiple MCP tool calls sequentially in a single round-trip across Core and active plugins (${activePluginSummary}).`,
					inputSchema: buildBatchInputSchema(batchToolNames),
					annotations: {
						title: 'Batch MCP Tool Calls',
						readOnlyHint: false,
						destructiveHint: true,
						idempotentHint: false,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_inspect_project',
					description:
						`Project introspection and cross-stack architectural inspection tool. Active plugins: [${activePluginSummary}]. Call before running grep or reading multiple files. Scopes: 'overview', 'stats', 'components', 'types', 'sql', 'slice', 'diff', 'tests', 'files'${contributedScopes.length > 0 ? ', ' + contributedScopes.map(s => `'${s}'`).join(', ') : ''}.`,
					inputSchema: buildInspectProjectInputSchema(contributedScopes, 'standard'),
					annotations: {
						title: 'Inspect Project Architecture',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				}
			]
		}
	})

	server.setRequestHandler(CallToolRequestSchema, async (request) => {
		const mode = getEffectiveMode()
		const state = await ensurePluginsResolved()
		const { name, arguments: args = {} } = request.params
		return await runWithMcpMode(mode, () =>
			dispatchTool(state, name, args as Record<string, unknown>)
		)
	})

	return server
}

export async function startServer(options: ICreateServerOptions = {}) {
	const cwd = options.cwd || process.cwd()
	pinServerRoot(cwd)
	const cliArgv = options.argv ?? process.argv.slice(2)
	const cliPluginSpecifiers = parsePluginCliArgs(cliArgv)
	const allSpecifiers = [...(options.pluginSpecifiers || []), ...cliPluginSpecifiers]

	let plugins: IMcpPlugin[]
	if (options.plugins) {
		const extra =
			allSpecifiers.length > 0
				? await loadExplicitPlugins(allSpecifiers, {
					baseDir: cwd,
					serverPackageRoot: options.serverPackageRoot
				})
				: []
		plugins = [...options.plugins, ...extra]
	} else {
		plugins = await loadServerPlugins({
			pluginSpecifiers: allSpecifiers,
			baseDir: cwd,
			serverPackageRoot: options.serverPackageRoot,
			disableAutoDiscovery: options.disableAutoDiscovery
		})
	}

	const effectiveMode = options.mode ?? resolveMcpMode(process.env.KATLUX_MCP_MODE)
	const effectiveAllowExec =
		options.allowExec ??
		parseAllowExecCliFlag(cliArgv) ??
		resolveAllowExecEnv(process.env.KATLUX_MCP_ALLOW_EXEC)
	const effectivePrewarm =
		options.prewarm ??
		parsePrewarmCliFlag(cliArgv) ??
		resolvePrewarmEnv(process.env.KATLUX_MCP_PREWARM)
	const state = resolvePluginStates(plugins, cwd, activeInfos =>
		createHostContext(cwd, activeInfos, [], effectiveMode, effectiveAllowExec)
	)

	if (cliArgv.includes('--stats')) {
		const res = await runWithMcpMode(effectiveMode, () =>
			handleInspectProject(
				{ scope: 'stats', cwd },
				{ enrichers: state.activeEnrichers, activePlugins: state.pluginInfos }
			)
		)
		console.log(res.content?.[0]?.text || '')
		process.exit(0)
	}

	const server = createServer({
		...options,
		mode: effectiveMode,
		allowExec: effectiveAllowExec,
		cwd,
		plugins,
		pluginSpecifiers: undefined,
		instructions: options.instructions ?? buildServerInstructions(state, effectiveMode)
	})
	const transport = options.transport ?? new StdioServerTransport()
	await server.connect(transport)
	const pluginNames = ['core', ...state.activePlugins.map(p => p.id)].join(', ')
	console.error(
		`[katlux-mcp-core] MCP Server running on stdio (mode: ${effectiveMode}, allowExec: ${effectiveAllowExec}, prewarm: ${effectivePrewarm}, active plugins: ${pluginNames})`
	)

	if (effectivePrewarm) {
		schedulePrewarm(cwd, {
			enrichers: state.activeEnrichers,
			activePlugins: state.pluginInfos
		})
	}

	return server
}

export type * from '@katlux/mcp-core/types'
export * from './introspection/index.js'
export * from './plugin/loader.js'
export {
	resolveMcpMode,
	getActiveMcpMode,
	runWithMcpMode,
	flattenPropertySchemaForLocalMode,
	flattenInputSchemaForLocalMode,
	flattenToolForLocalMode
} from './mode.js'
export {
	assertSafeWorkspace,
	assertInspectableRoot,
	assertNotUncPath,
	hasNtfsAdsPath,
	assertNotNtfsAdsPath,
	toCanonical,
	pinServerRoot,
	getPinnedServerRoot,
	setTestServerRoot,
	safeReadFile,
	isDenylistedPath,
	hasProjectSignals,
	hasInspectableProjectSignals,
	hasKatluxPackages,
	isDescendantOf,
	isKatluxWorkspace,
	fsSecurityHooks,
	SECRET_DENYLIST_PATTERNS
} from './utils/pathConfinement.js'
export { WorkspaceFS, createWorkspaceFS } from './utils/workspaceFs.js'
export {
	safeExec,
	resolveAllowExecEnv,
	parseAllowExecCliFlag,
	runWithSafeExecBatchScope,
	resetSafeExecRateLimiter,
	DEFAULT_SAFE_EXEC_TIMEOUT_MS,
	MAX_SAFE_EXEC_TIMEOUT_MS,
	DEFAULT_SAFE_EXEC_MAX_BUFFER,
	MAX_SAFE_EXEC_BUFFER,
	MAX_SAFE_EXEC_ERROR_CHARS,
	MAX_SAFE_EXEC_PER_BATCH,
	DEFAULT_SAFE_EXEC_RATE_LIMIT,
	DEFAULT_SAFE_EXEC_RATE_WINDOW_MS,
	DEFAULT_CHECK_SCRIPTS,
	DEFAULT_TEST_SCRIPTS,
	DEFAULT_ALLOWED_NPM_SCRIPTS
} from './utils/safeExec.js'
export { handleBatch, executeBatchCalls, batchSchema, buildBatchInputSchema, MAX_BATCH_CALLS } from './tools/batch.js'
export {
	handleInspectProject,
	inspectProjectSchema,
	buildInspectProjectInputSchema,
	CORE_INSPECT_SCOPES,
	truncateAtLineBoundary,
	wrapUntrustedWorkspaceContent,
	INSPECT_BUDGET_PROFILES,
	MAX_TEXT_CHARS,
	MAX_CODE_TEXT_CHARS,
	resolveInspectBudgetProfile,
	getScopeCharBudget,
	runGit,
	getGitHistory
} from './tools/inspectProject.js'
