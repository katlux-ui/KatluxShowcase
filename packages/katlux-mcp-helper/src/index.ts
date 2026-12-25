import { hasKatluxPackages, type IMcpHostContext, type IMcpPlugin, type IMcpToolResult } from '@katlux/mcp-core'
import pkg from '../package.json' with { type: 'json' }

import { handleScaffold } from './tools/scaffold.js'
import { handleValidateCode } from './tools/validateCode.js'
import { handleQuery } from './tools/query.js'
import { katluxEnricher } from './analyzers/katluxEnricher.js'
import { getHelperTools } from './toolDefinitions.js'
import type {
	IUnifiedScaffoldOptions,
	IValidateCodeArgs,
	IKatluxQueryArgs
} from '@katlux/mcp-helper/types'

export function dispatchHelperTool(
	name: string,
	args: Record<string, unknown>,
	hostCtx?: IMcpHostContext
): IMcpToolResult | null {
	const effectiveArgs = hostCtx?.cwd && !args.cwd ? { ...args, cwd: hostCtx.cwd } : args
	switch (name) {
		case 'katlux_query':
			return handleQuery(effectiveArgs as unknown as IKatluxQueryArgs)
		case 'katlux_scaffold':
			return handleScaffold(effectiveArgs as unknown as IUnifiedScaffoldOptions)
		case 'katlux_validate_code':
			return handleValidateCode(effectiveArgs as unknown as IValidateCodeArgs)
		default:
			return null
	}
}

export function createKatluxHelperPlugin(): IMcpPlugin {
	return {
		id: 'helper',
		name: '@katlux/mcp-helper',
		version: pkg.version,
		description: 'Katlux UI Toolkit & Data Providers MCP Plugin',
		isActiveForWorkspace: (root: string) => hasKatluxPackages(root),
		getTools: (ctx) => getHelperTools(ctx?.mode),
		handleTool: (name, args, hostCtx) => dispatchHelperTool(name, args, hostCtx),
		enricher: {
			...katluxEnricher,
			isActiveForWorkspace: (root: string) => hasKatluxPackages(root)
		},
		getGuidance: () => [
			'Use `katlux_query` for K* components, props, C*/A* DataProvider & cache/queue/cipher classes (`provider:all`), `use*` composables (`composable:*`), helper utilities (`helper:*`), preset architecture & override contracts (`preset:*`), project initialization & config (`init:*`, `config:*`), code & encrypted data migrations (`migration:code`, `migration:encryption`, `crypto:migration`), `--k-*` tokens, icons, and encryption; use `katlux_scaffold` to generate boilerplate and `katlux_validate_code` before finishing.'
		]
	}
}

export const createPlugin = createKatluxHelperPlugin
export default createKatluxHelperPlugin

export type * from '@katlux/mcp-helper/types'
export { katluxEnricher } from './analyzers/katluxEnricher.js'
export { analyzeProviders } from './analyzers/providerAnalyzer.js'
export { analyzePresets, checkPresetContractDrift } from './analyzers/presetAnalyzer.js'
export { ALL_KNOWN_TOKENS, DEPRECATED_KATLUX_COMPONENTS, DEPRECATED_KATLUX_PROPS, analyzeRouteDataFilters } from './analyzers/katluxComponentEnricher.js'
export { handleProvidersScope, handlePresetsScope } from './analyzers/providersAndPresetsScope.js'
export { handleGetComponent } from './tools/getComponent.js'
export { handleListComponents } from './tools/listComponents.js'
export { handleGetProvider } from './tools/getProvider.js'
export { handleListIcons } from './tools/listIcons.js'
export { handleGetTokens } from './tools/getTokens.js'
export { handleScaffold, handleScaffoldComponent, handleScaffoldProvider } from './tools/scaffold.js'
export { handleScaffoldPresetComponent } from './tools/scaffoldPresetComponent.js'
export { handleValidateCode } from './tools/validateCode.js'
export { handleCreatePreset } from './tools/createPreset.js'
export { handleLookupProp } from './tools/lookupProp.js'
export { handleGetEncryption } from './tools/getEncryption.js'
export { handleGetType } from './tools/getType.js'
export { handleGetPreset } from './tools/getPreset.js'
export { handleGetConfig, handleGetInit } from './tools/getConfig.js'
export { handleGetMigration } from './tools/getMigration.js'
export { handleQuery } from './tools/query.js'
export { detectScaffoldKind } from './tools/scaffold/index.js'
export { formatCompactQuery } from './tools/formatters/compactQueryFormatter.js'

