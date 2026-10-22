import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'

import { getComponentSchema, handleGetComponent } from './tools/getComponent.js'
import { listComponentsSchema, handleListComponents } from './tools/listComponents.js'
import { getProviderSchema, handleGetProvider } from './tools/getProvider.js'
import { listIconsSchema, handleListIcons } from './tools/listIcons.js'
import { getTokensSchema, handleGetTokens } from './tools/getTokens.js'
import { scaffoldSchema, handleScaffold } from './tools/scaffold.js'
import { validateCodeSchema, handleValidateCode } from './tools/validateCode.js'
import { lookupPropSchema, handleLookupProp } from './tools/lookupProp.js'
import { getEncryptionSchema, handleGetEncryption } from './tools/getEncryption.js'
import { getTypeSchema, handleGetType } from './tools/getType.js'
import type {
	IGetComponentArgs,
	IListComponentsArgs,
	IGetProviderArgs,
	IListIconsArgs,
	IGetTokensArgs,
	IScaffoldOptions,
	IValidateCodeArgs,
	ICreatePresetOptions,
	ILookupPropArgs,
	IGetEncryptionOptions,
	IGetTypeOptions
} from './types.js'

export function createServer() {
	const server = new Server(
		{
			name: 'katlux-mcp',
			version: '0.1.0-alpha.1'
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
					name: 'katlux_get_component',
					description: 'Returns the exact API schema (props, slots, events, example) for a single Katlux component. Supports optional filter to return only matching props/events to minimize tokens.',
					inputSchema: {
						type: 'object',
						properties: {
							name: {
								type: 'string',
								description: "Exact or partial component name (e.g. 'KDatatable', 'KButton', 'Modal')"
							},
							filter: {
								type: 'string',
								description: "Optional keyword filter to return only matching props, slots, or events (e.g. 'selection', 'virtual', 'modelValue') to minimize token consumption"
							}
						},
						required: ['name']
					}
				},
				{
					name: 'katlux_lookup_prop',
					description: 'Ultra-compact atomic lookup for a specific prop, event, or slot on a Katlux component (~40 tokens). Ideal for micro-edits and single property checks.',
					inputSchema: {
						type: 'object',
						properties: {
							component: {
								type: 'string',
								description: "Exact or partial component name (e.g. 'KDatatable', 'KButton', 'KCalendar')"
							},
							prop: {
								type: 'string',
								description: "Exact or partial prop, event, or slot name (e.g. 'selectAllScope', 'dataProvider', 'virtualScroll')"
							}
						},
						required: ['component', 'prop']
					}
				},
				{
					name: 'katlux_list_components',
					description: 'Lists Katlux components filtered by category (form, data, layout, navigation, feedback, charts, ecommerce) or keyword search.',
					inputSchema: {
						type: 'object',
						properties: {
							category: {
								type: 'string',
								enum: ['form', 'data', 'layout', 'navigation', 'feedback', 'charts', 'ecommerce'],
								description: 'Component category'
							},
							query: {
								type: 'string',
								description: 'Search filter'
							}
						}
					}
				},
				{
					name: 'katlux_get_provider',
					description: 'Returns data provider architecture, constructor options, caching strategies, encryption, and recipe for ADataProvider subclasses.',
					inputSchema: {
						type: 'object',
						properties: {
							name: {
								type: 'string',
								description: "Provider class name, e.g. 'CFlatClientDataProvider', 'CAPIFlatServerDataProvider', 'RequestProvider'"
							}
						},
						required: ['name']
					}
				},
				{
					name: 'katlux_list_icons',
					description: 'Searches or lists available SVG icons for KIcon and icon props to eliminate guessing icon names.',
					inputSchema: {
						type: 'object',
						properties: {
							query: {
								type: 'string',
								description: "Fuzzy search term for icons, e.g. 'arrow', 'check', 'user', 'menu'"
							}
						}
					}
				},
				{
					name: 'katlux_get_tokens',
					description: 'Returns Katlux CSS design tokens (variables) by category (color, surface, border, typography, button, input, table).',
					inputSchema: {
						type: 'object',
						properties: {
							category: {
								type: 'string',
								enum: ['color', 'surface', 'border', 'typography', 'button', 'input', 'table', 'other'],
								description: 'Token category filter'
							}
						}
					}
				},
				{
					name: 'katlux_scaffold',
					description: 'Generates ready-to-use, pristine Pug template and TypeScript script boilerplate for common patterns (datatable-page, form-with-validation, tree-explorer, chart-dashboard).',
					inputSchema: {
						type: 'object',
						properties: {
							template: {
								type: 'string',
								enum: ['datatable-page', 'form-with-validation', 'tree-explorer', 'chart-dashboard'],
								description: 'Architectural pattern template to generate'
							},
							entityName: {
								type: 'string',
								description: "Singular name of entity, e.g. 'Customer', 'User', 'Product'"
							},
							useServerProvider: {
								type: 'boolean',
								description: 'Use server-side CAPIFlatServerDataProvider vs client-side CFlatClientDataProvider',
								default: true
							}
						},
						required: ['template', 'entityName']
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
					name: 'katlux_get_encryption',
					description: 'Returns cryptographic architectures, cipher provider APIs, E2EE recipes, field-level encryption, tenant key wrapping, blind search indexing, and security instructions.',
					inputSchema: {
						type: 'object',
						properties: {
							topic: {
								type: 'string',
								description: "Topic, cipher class, or integration (e.g. 'overview', 'CWebCryptoEncryptionProvider', 'CECDHEncryptionProvider', 'CRSAEncryptionProvider', 'CNodeCryptoEncryptionProvider', 'CKeyManager', 'dataprovider', 'searchIndex', 'requestProvider', 'threatModel', 'securityGuarantees', 'keyManagement')"
							},
							section: {
								type: 'string',
								enum: ['all', 'reference', 'examples', 'instructions'],
								description: "Filter response to 'reference' (APIs & options), 'examples' (code snippets & recipes), or 'instructions' (threat model, AAD, guidelines) to minimize token consumption"
							},
							query: {
								type: 'string',
								description: "Fuzzy or keyword search query (e.g. 'AAD', 'wrappedKey', 'blind index', 'P-256', 'PBKDF2')"
							}
						}
					}
				},
				{
					name: 'katlux_get_type',
					description: 'Returns the exact, compile-safe TypeScript interface, type alias, or enum definition and import statement on demand to eliminate context bloat and hallucination.',
					inputSchema: {
						type: 'object',
						properties: {
							name: {
								type: 'string',
								description: "Name of the interface, type, or enum (e.g. 'IDataFilter', 'ITreeNode', 'IEncryptedPayload', 'ECacheStrategy', 'UseKatluxFormOptions')"
							},
							category: {
								type: 'string',
								enum: ['providers', 'encryption', 'toolkit', 'charts', 'ecommerce', 'all'],
								description: "Optional domain category filter ('providers', 'encryption', 'toolkit', 'charts', 'ecommerce', 'all')"
							}
						},
						required: ['name']
					}
				}
			]
		}
	})

	// Dispatch tool executions
	server.setRequestHandler(CallToolRequestSchema, async (request) => {
		const { name, arguments: args = {} } = request.params

		switch (name) {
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
			case 'katlux_scaffold':
				return handleScaffold(args as unknown as IScaffoldOptions)
			case 'katlux_validate_code':
				return handleValidateCode(args as unknown as IValidateCodeArgs)
			case 'katlux_create_preset':
				return handleCreatePreset(args as unknown as ICreatePresetOptions)
			case 'katlux_lookup_prop':
				return handleLookupProp(args as unknown as ILookupPropArgs)
			case 'katlux_get_encryption':
				return handleGetEncryption(args as unknown as IGetEncryptionOptions)
			case 'katlux_get_type':
				return handleGetType(args as unknown as IGetTypeOptions)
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
export { handleScaffold } from './tools/scaffold.js'
export { handleValidateCode } from './tools/validateCode.js'
export { handleCreatePreset } from './tools/createPreset.js'
export { handleLookupProp } from './tools/lookupProp.js'
export { handleGetEncryption } from './tools/getEncryption.js'
export { handleGetType } from './tools/getType.js'
