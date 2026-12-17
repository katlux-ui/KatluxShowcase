/**
 * Component, Provider, and Token Manifest Type Definitions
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
