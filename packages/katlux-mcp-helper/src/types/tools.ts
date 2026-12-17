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

