/**
 * Core type definitions for Katlux Model Context Protocol (MCP) Server
 */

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
	type: 'client' | 'server'
	constructorOptions: Array<{ name: string; type: string; description?: string }>
	methods: Array<{ name: string; signature: string; description?: string }>
	cachingSupported: boolean
	encryptionSupported: boolean
	recipe: string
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
}

export interface IValidationResult {
	valid: boolean
	issueCount: number
	issues: IValidationIssue[]
}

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

