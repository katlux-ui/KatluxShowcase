import type { ComponentCategory, TypeCategory } from './manifests.js'

export type ScaffoldTemplateType =
	| 'datatable-page'
	| 'form-with-validation'
	| 'tree-explorer'
	| 'chart-dashboard'
	| 'empty-page'
	| 'datatable-with-filters'
	| 'datatable-bulk-actions'
	| 'modal-crud-form'
	| 'tree-master-detail'

export type ScaffoldDensity = 'minimal' | 'full'

export type ScaffoldKind = 'component' | 'provider' | 'page' | 'preset' | 'preset-component'

export interface IUnifiedScaffoldOptions {
	kind?: ScaffoldKind
	// Component / Preset component
	component?: string
	variant?: string
	format?: 'pug' | 'html'
	density?: ScaffoldDensity
	// Provider
	provider?: string
	features?: ProviderFeature[]
	// Page
	template?: ScaffoldTemplateType
	pattern?: ScaffoldTemplateType
	entityName?: string
	useServerProvider?: boolean
	title?: string
	// Preset & Preset component
	name?: string
	base?: string
	targetDir?: string
	previewOnly?: boolean
	addScripts?: boolean
	presetName?: string
	targetPresetDir?: string
	writeToDisk?: boolean
	withTest?: boolean
	cwd?: string
}

export interface IScaffoldOptions {
	template?: ScaffoldTemplateType
	pattern?: ScaffoldTemplateType
	entityName?: string
	useServerProvider?: boolean
	title?: string
	format?: 'pug' | 'html'
	density?: ScaffoldDensity
}

export interface IScaffoldComponentOptions {
	component: string
	variant?: string
	format?: 'pug' | 'html'
	density?: ScaffoldDensity
}

export type ProviderFeature = 'caching' | 'encryption' | 'chunked' | 'pagination' | 'tag-invalidation' | 'batch'

export interface IScaffoldProviderOptions {
	provider: string
	entityName?: string
	features?: ProviderFeature[]
	density?: ScaffoldDensity
}

export interface ICreatePresetOptions {
	name: string
	base?: string
	targetDir?: string
	previewOnly?: boolean
	addScripts?: boolean
	cwd?: string
}

export interface IScaffoldPresetComponentOptions {
	component: string
	presetName?: string
	targetPresetDir?: string
	density?: ScaffoldDensity
	format?: 'pug' | 'html'
	writeToDisk?: boolean
	withTest?: boolean
	cwd?: string
}


export type EncryptionTopic =
	| 'overview'
	| 'symmetric'
	| 'hybrid'
	| 'ecdh'
	| 'rsa'
	| 'legacy'
	| 'node'
	| 'manager'
	| 'base'
	| 'dataprovider'
	| 'requestprovider'
	| 'searchIndex'
	| 'threatModel'
	| 'securityGuarantees'
	| 'keyManagement'
	| string

export interface IGetEncryptionOptions {
	topic?: EncryptionTopic
	section?: 'all' | 'reference' | 'examples' | 'instructions'
	query?: string
}

export interface IGetComponentArgs {
	name: string
	filter?: string
}

export interface IListComponentsArgs {
	category?: ComponentCategory
	query?: string
}

export interface IGetProviderArgs {
	name: string
}

export interface IListIconsArgs {
	query?: string
}

export interface IGetTokensArgs {
	category?: string
}

export interface IValidateCodeArgs {
	code?: string
	filePath?: string
	cwd?: string
	format?: 'compact' | 'json'
}

export interface ILookupPropArgs {
	component: string
	prop: string
}

export interface IGetTypeOptions {
	name: string | string[]
	category?: TypeCategory | 'all'
}

export interface IKatluxQueryArgs {
	query: string
	filter?: string
	format?: 'text' | 'json'
}

export interface IInspectProjectArgs {
	/** Inspection scope ('overview' | 'stats' | 'components' | 'providers' | 'presets' | 'types' | 'sql' | 'slice' | 'diff'). Default 'overview'. */
	scope?: 'overview' | 'stats' | 'components' | 'providers' | 'presets' | 'types' | 'sql' | 'slice' | 'diff'
	/** Keyword, entity, page, component (e.g. 'KDatatable'), CSS class/token, DB table, relative path, or git ref/range/target for 'diff'. Required for 'slice'. */
	target?: string
	/** If true (with target), includes the exact Lstart-Lend source code snippet (via safeReadFile + redaction) to save a read_file turn. Default: false. */
	includeCode?: boolean
	/** If true (with target), runs a fast on-demand git log for matched files and lists linked todo/ tasks. Default: false. */
	includeGit?: boolean
	/** Max items before truncation (bounded by the ~800-token response cap). */
	limit?: number
	/** Pagination offset index for list scopes (default: 0). */
	offset?: number
	/** 'text' (default, compact) | 'json' (programmatic) */
	format?: 'text' | 'json'
	/** Project root; validated by assertInspectableRoot. */
	cwd?: string
}

export type KatluxBatchToolName =
	| 'katlux_query'
	| 'katlux_get_type'
	| 'katlux_get_component'
	| 'katlux_lookup_prop'
	| 'katlux_get_provider'
	| 'katlux_get_tokens'
	| 'katlux_list_icons'
	| 'katlux_scaffold_component'
	| 'katlux_scaffold_preset_component'
	| 'katlux_scaffold_provider'
	| 'katlux_scaffold'
	| 'katlux_create_preset'
	| 'katlux_validate_code'
	| 'katlux_inspect_project'

export interface IKatluxBatchCall {
	tool: KatluxBatchToolName
	args: Record<string, unknown>
}

export interface IKatluxBatchArgs {
	calls: IKatluxBatchCall[]
}

export interface IMcpToolContentAnnotations {
	audience?: Array<'user' | 'assistant'>
	priority?: number
	lastModified?: string
}

export interface IMcpToolTextContent {
	type: 'text'
	text: string
	annotations?: IMcpToolContentAnnotations
	_meta?: Record<string, unknown>
}

export interface IMcpToolResult {
	content: IMcpToolTextContent[]
	isError?: boolean
	[key: string]: unknown
}
