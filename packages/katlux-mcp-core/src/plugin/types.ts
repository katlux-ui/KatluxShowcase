import type { IFileFacts, IWorkspaceIndex } from '../introspection/types.js'
import type { IInspectProjectArgs, IMcpToolResult, TMcpMode } from '../types/tools.js'

export interface IActivePluginInfo {
	id: string
	packageName: string
	version: string
	active: boolean
	statusReason?: string
	tools: string[]
	scopes?: string[]
	guidance?: string[]
}

export interface IMcpPluginTool {
	name: string
	description: string
	inputSchema: Record<string, unknown>
	annotations?: {
		title?: string
		readOnlyHint?: boolean
		destructiveHint?: boolean
		idempotentHint?: boolean
		openWorldHint?: boolean
	}
}

export interface IMcpHostContext {
	cwd: string
	mode?: TMcpMode
	allowExec?: boolean
	activePlugins: IActivePluginInfo[]
	getWorkspaceIndex: (root?: string) => Promise<IWorkspaceIndex>
	clearWorkspaceIndexCache: (root?: string) => void
}

export interface IWorkspaceEnricher {
	id: string
	/** Optional predicate allowing a plugin to disable itself for non-matching workspaces (e.g. non-Katlux repos). */
	isActiveForWorkspace?: (root: string) => boolean
	/** Enriches Layer 1 file facts during workspace scanning without Core containing domain-specific manifests. */
	enrichFileFacts?: (
		relPath: string,
		content: string,
		facts: IFileFacts,
		ctx: { root: string; packageCache?: Map<string, string> }
	) => void
	/** Enriches Layer 2 ProjectGraph with plugin-specific nodes and edges. */
	enrichGraph?: (index: IWorkspaceIndex) => void
	/** Optional extra fields/lines surfaced in `scope: 'overview'`. */
	getOverviewExtras?: (index: IWorkspaceIndex) => {
		packages?: Record<string, string>
		counts?: Record<string, number>
		summaryLines?: string[]
	} | undefined
	/** Optional custom `katlux_inspect_project` scope handler (e.g. 'providers', 'presets'). */
	inspectScope?: (
		scope: string,
		index: IWorkspaceIndex,
		args: IInspectProjectArgs
	) => string | undefined
	/** Scope names contributed by this enricher to `katlux_inspect_project`. */
	contributedScopes?: string[]
}

export interface IMcpPlugin {
	id: string
	name: string
	version: string
	description?: string
	/** Optional predicate allowing a plugin to disable itself for non-matching workspaces. */
	isActiveForWorkspace?: (root: string) => boolean
	/** Returns MCP tool definitions exposed by this plugin for the active workspace. */
	getTools?: (ctx: IMcpHostContext) => IMcpPluginTool[]
	/** Handles tool invocation for tools owned by this plugin. Returns null if not handled. */
	handleTool?: (
		name: string,
		args: Record<string, unknown>,
		ctx: IMcpHostContext
	) => Promise<IMcpToolResult | null> | IMcpToolResult | null
	/** Optional workspace AST/graph enricher attached to Core's scanner and inspector. */
	enricher?: IWorkspaceEnricher
	/** Concise guidance bullets surfaced by Core to direct AI assistants on when to call this plugin's tools. */
	getGuidance?: (root: string) => string[]
}

export type TMcpPluginFactory = () => IMcpPlugin

