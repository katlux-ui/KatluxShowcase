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
