/**
 * Centralized Type Definitions for @katlux/mcp-helper
 *
 * Consolidates manifest, tool, validator, migration, preset, config,
 * scaffold, and utility types at the package root (`@katlux/mcp-helper/types`).
 */

export type { IMcpToolResult, IMcpToolTextContent, IMcpToolContentAnnotations } from '@katlux/mcp-core'

// ============================================================================
// Component, Provider, Composable, and Token Manifest Types
// ============================================================================

export interface IComponentProp {
	name: string
	type: string
	required?: boolean
	default?: string
	description?: string
}

export interface IComponentSlot {
	name: string
	description?: string
}

export interface IComponentEvent {
	name: string
	description?: string
}

export type ComponentCategory =
	| 'form'
	| 'data'
	| 'layout'
	| 'navigation'
	| 'feedback'
	| 'charts'
	| 'ecommerce'

export interface IComponentDefinition {
	name: string
	description: string
	category: ComponentCategory
	props: IComponentProp[]
	slots: IComponentSlot[]
	events: IComponentEvent[]
	example: string
}

export interface IProviderDefinition {
	name: string
	description: string
	type: 'client' | 'server' | 'base' | 'composable' | 'crypto' | 'hybrid'
	constructorOptions: Array<{ name: string; type: string; description?: string }>
	methods: Array<{ name: string; signature: string; description?: string }>
	protectedMethods?: Array<{ name: string; signature: string; description?: string }>
	cachingSupported: boolean
	encryptionSupported: boolean
	recipe: string
}

export interface IComposableParameter {
	name: string
	type: string
	description?: string
}

export interface IComposableDefinition {
	name: string
	kind: 'composable' | 'helper'
	package: string
	importPath: string
	autoImported: boolean
	signature: string
	description: string
	parameters: IComposableParameter[]
	returns?: string
	example: string
}

export interface ITokenCategory {
	category: string
	description?: string
	tokens: Array<{ name: string; value: string; description?: string }>
}

export interface IValidationIssue {
	severity: 'error' | 'warning'
	line?: number
	message: string
	suggestion?: string
	replacement?: string
}

export interface IValidationResult {
	valid: boolean
	issueCount: number
	issues: IValidationIssue[]
}

export type TypeKind = 'interface' | 'type' | 'enum' | 'class'

export type TypeCategory = 'providers' | 'encryption' | 'toolkit' | 'charts' | 'ecommerce' | 'common'

export interface ITypeDefinition {
	name: string
	kind: TypeKind
	package: string
	category: TypeCategory
	importStatement: string
	definition: string
	description?: string
	relatedTypes?: string[]
}

export type MigrationKind = 'component' | 'prop' | 'event' | 'slot' | 'type' | 'api' | 'token' | 'config'

export type MigrationStatus = 'removed' | 'deprecated' | 'renamed' | 'behavior-changed'

export interface ICodeMigrationEntry {
	id: string
	version: string
	fromVersion: string
	toVersion: string
	kind: MigrationKind
	status: MigrationStatus
	package: string
	symbol: string
	from: string
	to: string
	severity: 'error' | 'warning'
	suggestion: string
	before?: string
	after?: string
	notes?: string
}

export interface ICodeMigrationVersionSection {
	version: string
	releaseDate?: string
	upgradePath: string
	summary: string
	entries: ICodeMigrationEntry[]
}

export interface IValidatorMigrationRule {
	to: string
	version: string
	severity: 'error' | 'warning'
	suggestion: string
}

export interface ICodeMigrationsValidatorRules {
	components: Record<string, IValidatorMigrationRule>
	props: Record<string, Record<string, IValidatorMigrationRule>>
	events: Record<string, Record<string, IValidatorMigrationRule>>
	slots: Record<string, Record<string, IValidatorMigrationRule>>
	types: Record<string, IValidatorMigrationRule>
	tokens: Record<string, IValidatorMigrationRule>
}

export interface IEncryptionMigrationStep {
	step: number
	id: string
	title: string
	summary: string
	apis: string[]
	checks?: string[]
	codeExample: string
	warnings?: string[]
}

export interface IEncryptionMigrationTopic {
	id: string
	title: string
	summary: string
	policy?: string[]
	steps: IEncryptionMigrationStep[]
	changelogConvention?: string[]
	references?: string[]
}

export interface IMigrationsManifest {
	generatedFrom: string
	code: {
		title: string
		summary: string
		versions: ICodeMigrationVersionSection[]
		validatorRules: ICodeMigrationsValidatorRules
	}
	encryption: IEncryptionMigrationTopic
}

// ============================================================================
// Tool Option, Argument, Preset, Config, and Utility Types
// ============================================================================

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
	component?: string
	variant?: string
	format?: 'pug' | 'html'
	density?: ScaffoldDensity
	provider?: string
	features?: ProviderFeature[]
	template?: ScaffoldTemplateType
	pattern?: ScaffoldTemplateType
	entityName?: string
	useServerProvider?: boolean
	title?: string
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

/** Rendered Pug/HTML templates and `<script setup>` code for a scaffolded component. */
export interface ComponentSnippetDef {
	templatePug: string
	templateHtml: string
	script: string
}

/** Factory signature for producing a component snippet given a variant and density. */
export type SnippetBuilder = (variant?: string, density?: ScaffoldDensity) => ComponentSnippetDef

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
	| 'migration'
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
	filter?: string
}

export interface IGetComposableArgs {
	name: string
	kind?: 'composable' | 'helper'
	filter?: string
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

export interface IGetPresetArgs {
	target: string
	filter?: string
}

export interface IGetConfigArgs {
	target: string
	domain?: 'config' | 'init'
	filter?: string
}

export interface IGetMigrationArgs {
	target: string
	filter?: string
}

export interface IPresetContractProp {
	name: string
	type: string
	required: boolean
}

export interface IPresetContractEmit {
	name: string
	signature: string
}

export interface IPresetContractManifestEntry {
	name: string
	rootTag: string
	rootClass: string
	props: IPresetContractProp[]
	defaults: Record<string, string>
	emits: IPresetContractEmit[]
	slots: string[]
	typeImports: string[]
}

export interface IBuiltinPresetSpec {
	name: string
	package: string
	installCommand: string | null
	kind: 'built-in-fallback' | 'token-and-template' | 'token-only'
	description: string
	exampleConfig: Record<string, unknown>
}

export interface IConfigSectionSpec {
	id: 'presets' | 'providers'
	appConfigKey: string
	description: string
	fields: Record<string, string>
	example: Record<string, unknown>
}

export interface ITopicGuideSpec {
	topic: string
	title: string
	summary: string
	rules?: string[]
	commands?: string[]
	files?: Array<{ path: string; description: string }>
	packages?: Array<{
		name: string
		version: string
		description: string
		installCommand: string
	}>
	codeExample?: {
		filename: string
		language: string
		code: string
	}
	notes?: string[]
}

export interface IFuzzyMatchOptions {
	maxDist?: number
	maxRatio?: number
	normalize?: boolean
}
