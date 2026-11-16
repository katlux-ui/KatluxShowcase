import { hasKatluxPackages, type IMcpPlugin, type IMcpToolResult } from '@katlux/mcp-core'
import pkg from '../package.json' with { type: 'json' }

import { handleGetComponent } from './tools/getComponent.js'
import { handleListComponents } from './tools/listComponents.js'
import { handleGetProvider } from './tools/getProvider.js'
import { handleListIcons } from './tools/listIcons.js'
import { handleGetTokens } from './tools/getTokens.js'
import { handleScaffold, handleScaffoldComponent, handleScaffoldProvider } from './tools/scaffold.js'
import { handleValidateCode } from './tools/validateCode.js'
import { handleLookupProp } from './tools/lookupProp.js'
import { handleGetEncryption } from './tools/getEncryption.js'
import { handleGetType } from './tools/getType.js'
import { handleCreatePreset } from './tools/createPreset.js'
import { handleScaffoldPresetComponent } from './tools/scaffoldPresetComponent.js'
import { handleQuery } from './tools/query.js'
import { katluxEnricher } from './analyzers/katluxEnricher.js'
import { KATLUX_HELPER_TOOLS } from './toolDefinitions.js'
import type {
	IGetComponentArgs,
	IListComponentsArgs,
	IGetProviderArgs,
	IListIconsArgs,
	IGetTokensArgs,
	IUnifiedScaffoldOptions,
	IScaffoldComponentOptions,
	IScaffoldPresetComponentOptions,
	IScaffoldProviderOptions,
	IValidateCodeArgs,
	ICreatePresetOptions,
	ILookupPropArgs,
	IGetEncryptionOptions,
	IGetTypeOptions,
	IKatluxQueryArgs
} from './types.js'

export function dispatchHelperTool(name: string, args: Record<string, unknown>): IMcpToolResult | null {
	switch (name) {
		case 'katlux_query':
			return handleQuery(args as unknown as IKatluxQueryArgs)
		case 'katlux_scaffold':
			return handleScaffold(args as unknown as IUnifiedScaffoldOptions)
		case 'katlux_validate_code':
			return handleValidateCode(args as unknown as IValidateCodeArgs)
		case 'katlux_get_component':
			return handleGetComponent(args as unknown as IGetComponentArgs)
		case 'katlux_list_components':
			return handleListComponents(args as unknown as IListComponentsArgs)
		case 'katlux_get_provider':
			return handleGetProvider(args as unknown as IGetProviderArgs)
		case 'katlux_list_icons':
			return handleListIcons(args as unknown as IListIconsArgs)
		case 'katlux_get_tokens':
			return handleGetTokens(args as unknown as IGetTokensArgs)
		case 'katlux_scaffold_component':
			return handleScaffoldComponent(args as unknown as IScaffoldComponentOptions)
		case 'katlux_scaffold_provider':
			return handleScaffoldProvider(args as unknown as IScaffoldProviderOptions)
		case 'katlux_create_preset':
			return handleCreatePreset(args as unknown as ICreatePresetOptions)
		case 'katlux_scaffold_preset_component':
			return handleScaffoldPresetComponent(args as unknown as IScaffoldPresetComponentOptions)
		case 'katlux_lookup_prop':
			return handleLookupProp(args as unknown as ILookupPropArgs)
		case 'katlux_get_encryption':
			return handleGetEncryption(args as unknown as IGetEncryptionOptions)
		case 'katlux_get_type':
			return handleGetType(args as unknown as IGetTypeOptions)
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
		getTools: () => KATLUX_HELPER_TOOLS,
		handleTool: (name, args) => dispatchHelperTool(name, args),
		enricher: {
			...katluxEnricher,
			isActiveForWorkspace: (root: string) => hasKatluxPackages(root)
		},
		getGuidance: () => [
			'Use `katlux_query` for K* components, props, C*DataProvider recipes, `--k-*` tokens, icons, and encryption; use `katlux_scaffold` to generate boilerplate and `katlux_validate_code` before finishing.'
		]
	}
}

export const createPlugin = createKatluxHelperPlugin
export default createKatluxHelperPlugin

export * from './types.js'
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
export { handleQuery } from './tools/query.js'
export { detectScaffoldKind } from './tools/scaffold/index.js'
export { formatCompactQuery } from './tools/formatters/compactQueryFormatter.js'

