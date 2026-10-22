import type { ComponentCategory, TypeCategory } from './manifests.js'

export type ScaffoldTemplateType =
	| 'datatable-page'
	| 'form-with-validation'
	| 'tree-explorer'
	| 'chart-dashboard'

export interface IScaffoldOptions {
	template: ScaffoldTemplateType
	entityName: string
	useServerProvider?: boolean
	title?: string
}

export interface ICreatePresetOptions {
	name: string
	base?: string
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
	code: string
}

export interface ILookupPropArgs {
	component: string
	prop: string
}

export interface IGetTypeOptions {
	name: string
	category?: TypeCategory | 'all'
}
