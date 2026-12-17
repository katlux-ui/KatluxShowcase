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

