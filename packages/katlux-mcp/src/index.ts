import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import pkg from '../package.json' with { type: 'json' }

import { getComponentSchema, handleGetComponent } from './tools/getComponent.js'
import { listComponentsSchema, handleListComponents } from './tools/listComponents.js'
import { getProviderSchema, handleGetProvider } from './tools/getProvider.js'
import { listIconsSchema, handleListIcons } from './tools/listIcons.js'
import { getTokensSchema, handleGetTokens } from './tools/getTokens.js'
import {
	scaffoldSchema,
	handleScaffold,
	scaffoldComponentSchema,
	handleScaffoldComponent,
	scaffoldProviderSchema,
	handleScaffoldProvider
} from './tools/scaffold.js'
import { validateCodeSchema, handleValidateCode } from './tools/validateCode.js'
import { lookupPropSchema, handleLookupProp } from './tools/lookupProp.js'
import { getEncryptionSchema, handleGetEncryption } from './tools/getEncryption.js'
import { getTypeSchema, handleGetType } from './tools/getType.js'
import { createPresetSchema, handleCreatePreset } from './tools/createPreset.js'
import { scaffoldPresetComponentSchema, handleScaffoldPresetComponent } from './tools/scaffoldPresetComponent.js'
import { batchSchema, handleBatch } from './tools/batch.js'
import { querySchema, handleQuery } from './tools/query.js'
import type {
	IGetComponentArgs,
	IListComponentsArgs,
	IGetProviderArgs,
	IListIconsArgs,
	IGetTokensArgs,
	IScaffoldOptions,
	IScaffoldComponentOptions,
	IScaffoldPresetComponentOptions,
	IScaffoldProviderOptions,
	IValidateCodeArgs,
	ICreatePresetOptions,
	ILookupPropArgs,
	IGetEncryptionOptions,
	IGetTypeOptions,
	IKatluxBatchArgs,
	IKatluxQueryArgs
} from './types.js'

export function createServer() {
	const server = new Server(
		{
			name: 'katlux-mcp',
			version: pkg.version
		},
		{
			capabilities: {
				tools: {}
			}
		}
	)

	// Register tools list
	server.setRequestHandler(ListToolsRequestSchema, async () => {
		return {
			tools: [
				{
					name: 'katlux_query',
					description:
						"Polymorphic inspection tool for Katlux UI toolkit. Consolidates type, component, prop, provider, design token, SVG icon, and encryption lookups into a single high-efficiency query. Supports prefixes: 'type:<Name>' (e.g. 'type:IDataFilter', 'type:ECacheStrategy'), 'component:<Name>' (e.g. 'component:KDatatable', 'component:KModal'), 'prop:<Comp>.<Prop>' (e.g. 'prop:KDatatable.virtualScroll'), 'provider:<Name>' (e.g. 'provider:CAPIFlatServerDataProvider'), 'token:<Category>' (e.g. 'token:color'), 'icon:<Name>' (e.g. 'icon:arrow', 'icon:all'), 'crypto:<Topic>' (e.g. 'crypto:overview', 'crypto:symmetric'). Plain queries without prefix (e.g. 'IDataFilter', 'KDatatable', 'CAPIFlatServerDataProvider') are automatically resolved by smart domain matching.",
					inputSchema: {
						type: 'object',
						properties: {
							query: {
								type: 'string',
								description:
									"Domain-prefixed query string or keyword to inspect. Supported prefixes: 'type:<Name>', 'component:<Name>', 'prop:<Comp>.<Prop>', 'provider:<Name>', 'token:<Category>', 'icon:<Name>', 'crypto:<Topic>'. Plain names without prefix are auto-resolved."
							},
							filter: {
								type: 'string',
								description:
									"Optional filter or sub-section to narrow down results: for components (filters props, slots, or events), for encryption ('reference', 'examples', 'instructions'), or for types (category filter)."
							}
						},
						required: ['query']
					}
				},
				{
					name: 'katlux_scaffold_component',
					description: 'Generates ready-to-use atomic component template (Pug or HTML) and script logic for any Katlux component with strict TypeScript types.',
					inputSchema: {
						type: 'object',
						properties: {
							component: {
								type: 'string',
								description: "Component name, e.g. 'KDatatable', 'KCombobox', 'KModal', 'KGantt', 'KDatePicker', 'KTabs', 'KButton'"
							},
							variant: {
								type: 'string',
								description: "Optional pattern variant, e.g. 'default', 'virtual', 'remote-search', 'range-mode', 'custom-cells'"
							},
							format: {
								type: 'string',
								enum: ['pug', 'html'],
								description: "Template syntax: 'pug' (default) or 'html'",
								default: 'pug'
							},
							density: {
								type: 'string',
								enum: ['minimal', 'full'],
								description: "Scaffolding density mode: 'minimal' (default, compact compile-safe code omitting redundant defaults and empty stubs) or 'full' (complete starter boilerplate with handlers, slots, and footers)",
								default: 'minimal'
							}
						},
						required: ['component']
					}
				},
				{
					name: 'katlux_scaffold_provider',
					description: 'Generates isolated data or cipher provider instantiation code with feature presets (caching, encryption, chunked, pagination, tag-invalidation).',
					inputSchema: {
						type: 'object',
						properties: {
							provider: {
								type: 'string',
								description: "Provider class name, e.g. 'CAPIFlatServerDataProvider', 'CFlatClientDataProvider', 'RequestProvider', 'CWebCryptoEncryptionProvider', 'CTreeClientDataProvider'"
							},
							entityName: {
								type: 'string',
								description: "Entity name for route/model conventions, e.g. 'Invoice', 'Customer', 'Product'"
							},
							features: {
								type: 'array',
								items: {
									type: 'string',
									enum: ['caching', 'encryption', 'chunked', 'pagination', 'tag-invalidation', 'batch']
								},
								description: 'Enabled feature presets'
							},
							density: {
								type: 'string',
								enum: ['minimal', 'full'],
								description: "Scaffolding density mode: 'minimal' (default, compact compile-safe code omitting redundant defaults and empty stubs) or 'full' (complete starter boilerplate with interfaces and helpers)",
								default: 'minimal'
							}
						},
						required: ['provider']
					}
				},
				{
					name: 'katlux_scaffold',
					description: 'Generates ready-to-use, composite architectural blocks and page layouts (empty-page, datatable-with-filters, datatable-bulk-actions, modal-crud-form, tree-master-detail, chart-dashboard) with Pug/HTML support.',
					inputSchema: {
						type: 'object',
						properties: {
							template: {
								type: 'string',
								enum: [
									'datatable-page',
									'form-with-validation',
									'tree-explorer',
									'chart-dashboard',
									'empty-page',
									'datatable-with-filters',
									'datatable-bulk-actions',
									'modal-crud-form',
									'tree-master-detail'
								],
								description: 'Architectural pattern template to generate'
							},
							pattern: {
								type: 'string',
								enum: [
									'datatable-page',
									'form-with-validation',
									'tree-explorer',
									'chart-dashboard',
									'empty-page',
									'datatable-with-filters',
									'datatable-bulk-actions',
									'modal-crud-form',
									'tree-master-detail'
								],
								description: 'Alias for template: composite pattern name'
							},
							entityName: {
								type: 'string',
								description: "Singular name of entity, e.g. 'Customer', 'User', 'Product'"
							},
							useServerProvider: {
								type: 'boolean',
								description: 'Use server-side CAPIFlatServerDataProvider vs client-side CFlatClientDataProvider',
								default: true
							},
							format: {
								type: 'string',
								enum: ['pug', 'html'],
								description: "Template syntax: 'pug' (default) or 'html'",
								default: 'pug'
							},
							density: {
								type: 'string',
								enum: ['minimal', 'full'],
								description: "Scaffolding density mode: 'minimal' (default, compact compile-safe code omitting redundant defaults and empty stubs) or 'full' (complete starter boilerplate with handlers, slots, and footers)",
								default: 'minimal'
							}
						},
						required: ['entityName']
					}
				},
				{
					name: 'katlux_validate_code',
					description: 'Self-correction linter. Validates Pug/Vue snippets against Katlux component APIs, checking for wrong props, missing data providers, hardcoded hex colors, and inline styles.',
					inputSchema: {
						type: 'object',
						properties: {
							code: {
								type: 'string',
								description: 'Pug template or Vue single-file component code to validate'
							}
						},
						required: ['code']
					}
				},
				{
					name: 'katlux_create_preset',
					description: 'Scaffolds a new Katlux visual preset using the single-source-of-truth createPreset engine, generating directory structure, css-variables.scss token overrides, and app.config.ts configuration snippet.',
					inputSchema: {
						type: 'object',
						properties: {
							name: {
								type: 'string',
								description: 'Name of your new preset in kebab-case (e.g. "cyber-brand", "my-theme")'
							},
							base: {
								type: 'string',
								description: 'Base preset to inherit from with zero-copy fallback (e.g. "modern", "dark")'
							},
							cwd: {
								type: 'string',
								description: 'Target working directory / project root path'
							}
						},
						required: ['name']
					}
				},
				{
					name: 'katlux_scaffold_preset_component',
					description: 'Scaffolds an atomic preset component override (e.g. KButton, KDatatable) into presets/<presetName>/components/<Component>/<Component>.vue backed by preset contracts.',
					inputSchema: {
						type: 'object',
						properties: {
							component: {
								type: 'string',
								description: "Component name to override in preset, e.g. 'KButton', 'KDatatable', 'KModal', 'KCombobox', 'KDatePicker'"
							},
							presetName: {
								type: 'string',
								description: "Target preset name in kebab-case (e.g. 'cyber-brand', 'my-theme'). Required if writeToDisk is true"
							},
							density: {
								type: 'string',
								enum: ['minimal', 'full'],
								description: "Scaffolding density: 'minimal' (default, compact typed contract < 350 tokens) or 'full' (rich comments, CSS token hooks, cascade headers)",
								default: 'minimal'
							},
							format: {
								type: 'string',
								enum: ['pug', 'html'],
								description: "Template syntax: 'pug' (default) or 'html'",
								default: 'pug'
							},
							writeToDisk: {
								type: 'boolean',
								description: "If true, writes the generated component SFC to presets/<presetName>/components/<Component>/<Component>.vue",
								default: false
							},
							withTest: {
								type: 'boolean',
								description: "If true, returns companion Vitest test snippet in the response payload (never forced to disk)",
								default: false
							},
							cwd: {
								type: 'string',
								description: 'Current working directory / project root path (defaults to process.cwd())'
							}
						},
						required: ['component']
					}
				},

				{
					name: 'katlux_batch',
					description: 'Executes multiple Katlux MCP tool calls in a single round-trip (e.g. get_type + lookup_prop + scaffold_component) to minimize conversation turns and reduce context token ingestion.',
					inputSchema: {
						type: 'object',
						properties: {
							calls: {
								type: 'array',
								items: {
									type: 'object',
									properties: {
										tool: {
											type: 'string',
											enum: [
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
												'katlux_validate_code'
											],
											description: 'Target tool to invoke'
										},
										args: {
											type: 'object',
											description: 'Arguments payload for the target tool'
										}
									},
									required: ['tool', 'args']
								},
								description: 'List of tool calls to execute sequentially in memory'
							}
						},
						required: ['calls']
					}
				}
			]
		}
	})

	// Dispatch tool executions
	server.setRequestHandler(CallToolRequestSchema, async (request) => {
		const { name, arguments: args = {} } = request.params

		switch (name) {
			case 'katlux_query':
				return handleQuery(args as unknown as IKatluxQueryArgs)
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
			case 'katlux_scaffold':
				return handleScaffold(args as unknown as IScaffoldOptions)
			case 'katlux_validate_code':
				return handleValidateCode(args as unknown as IValidateCodeArgs)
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
			case 'katlux_batch':
				return handleBatch(args as unknown as IKatluxBatchArgs)
			default:
				throw new Error(`Unknown tool: ${name}`)
		}
	})

	return server
}

export async function startServer() {
	const server = createServer()
	const transport = new StdioServerTransport()
	await server.connect(transport)
	console.error('[katlux-mcp] Katlux MCP Server running on stdio')
}

// Re-export tools and helpers
export * from './types.js'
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
export { handleBatch } from './tools/batch.js'
export { handleQuery } from './tools/query.js'
