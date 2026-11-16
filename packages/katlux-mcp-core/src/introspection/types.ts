/**
 * Core type declarations for MCP project introspection & in-memory graph.
 */

import type { IWorkspaceGitCache } from './git/types.js'
import type { IActivePluginInfo, IWorkspaceEnricher } from '../plugin/types.js'

export type TFileKind =
	| 'vue-page'
	| 'vue-component'
	| 'provider'
	| 'composable'
	| 'server-route'
	| 'sql'
	| 'prisma'
	| 'type-declaration'
	| 'config'
	| 'test'
	| 'todo'
	| 'other'

export interface IFileImportSpecifier {
	imported: string
	local: string
}

export interface IFileImport {
	source: string
	resolvedPath?: string
	specifiers: IFileImportSpecifier[]
	isTypeOnly?: boolean
}

export interface IComponentPropUsage {
	name: string
	value?: string
	isBound?: boolean
	line?: number
}

export interface IComponentSlotUsage {
	name: string
	line?: number
}

export interface IComponentEventUsage {
	name: string
	handler?: string
	line?: number
}

export interface IComponentUsageFact {
	name: string
	rawName: string
	isKatlux: boolean
	lineStart: number
	lineEnd: number
	props: IComponentPropUsage[]
	slots: IComponentSlotUsage[]
	events: IComponentEventUsage[]
	dataProviderBinding?: string
	parentComponent?: string
	warnings?: string[]
}

export interface IStyleFact {
	lineStart?: number
	lineEnd?: number
	scoped?: boolean
	lang?: string
	classes?: string[]
	tokens?: string[]
	importedFiles?: string[]
}

export interface IProviderFact {
	name: string
	type: string
	genericType?: string
	options?: Record<string, any>
	lineStart?: number
	lineEnd?: number
	apiUrl?: {
		url: string
		confidence: TConfidence
		candidates?: string[]
		routeFilePath?: string
		routeLineStart?: number
		routeLineEnd?: number
	}
	deprecated?: string | boolean
}

export interface IRouteFact {
	path: string
	method?: string
	lineStart?: number
	lineEnd?: number
	isCatchAll?: boolean
	usesDataFilter?: boolean
	filterImports?: string[]
}

export interface IDatabaseColumn {
	name: string
	type: string
	isPrimaryKey?: boolean
	isForeignKey?: boolean
	references?: string
	isUnique?: boolean
	isNullable?: boolean
}

export interface IDatabaseAlteration {
	filePath: string
	line: number
	statement: string
	kind?: string
	tableName?: string
	columnName?: string
	columnType?: string
}

export interface IEmbeddedQueryFact {
	kind: 'sql' | 'mongodb' | 'firestore' | 'supabase' | 'dynamodb' | 'redis'
	operation: string
	target: string
	columns?: string[]
	filePath: string
	line: number
	confidence: TConfidence
	rawSnippet?: string
}

export interface IDatabaseTableFact {
	name: string
	kind: 'table' | 'collection' | 'view'
	source: 'drizzle' | 'prisma' | 'kysely' | 'typeorm' | 'sequelize' | 'mongoose' | 'sql' | 'firestore' | 'supabase' | 'dynamodb' | 'redis'
	lineStart?: number
	lineEnd?: number
	columns: IDatabaseColumn[]
	alterations?: IDatabaseAlteration[]
	seedInsertsCount?: number
	indexes?: string[]
}

export interface IProjectMember {
	name: string
	type?: string
	signature?: string
	deprecated?: string | boolean
	optional?: boolean
	lineStart?: number
	lineEnd?: number
}

export interface ITypeFact {
	name: string
	kind: 'class' | 'interface' | 'type' | 'enum' | 'function'
	lineStart?: number
	lineEnd?: number
	deprecated?: string | boolean
	signature?: string
	members?: IProjectMember[]
	isKatluxConnected?: boolean
	connectedReasons?: string[]
}

export interface IPresetOverrideFact {
	componentName: string
	filePath: string
	lineStart: number
	lineEnd: number
	props: string[]
	emits: string[]
	slots: string[]
	status?: string
	driftWarnings?: string[]
}

export interface IPresetFact {
	name: string
	isWorkspacePackage: boolean
	path: string
	overrides: IPresetOverrideFact[]
}

export interface IPackageVersionGate {
	packageName: string
	operator: '>=' | '>' | '<=' | '<' | '=' | '^' | '~'
	targetVersion: string
	installedVersion?: string
	status: 'blocked' | 'ready' | 'uninstalled'
}

export interface IAnnotationFact {
	kind: 'workaround' | 'todo' | 'fixme' | 'hack'
	line: number
	message: string
	taskId?: string
	packageGate?: IPackageVersionGate
}

export interface IFileFacts {
	kind: TFileKind
	components?: string[]
	componentUsages?: IComponentUsageFact[]
	katluxComponents?: string[]
	declaredProps?: string[]
	declaredEmits?: string[]
	declaredSlots?: string[]
	providers?: IProviderFact[]
	routes?: IRouteFact[]
	styles?: IStyleFact
	styleBlocks?: IStyleFact[]
	database?: {
		tables?: string[]
		models?: string[]
		collections?: string[]
		schemas?: IDatabaseTableFact[]
		alterations?: IDatabaseAlteration[]
		queries?: IEmbeddedQueryFact[]
		seedInserts?: Record<string, number>
	}
	types?: ITypeFact[]
	todoTasks?: string[]
	referencedFiles?: string[]
	annotations?: IAnnotationFact[]
}

export interface IFileRecord {
	filePath: string
	mtimeMs: number
	size: number
	imports: IFileImport[]
	exports: string[]
	facts: IFileFacts
}

export interface IExternalField {
	name: string
	type?: string
	deprecated?: string | boolean
	optional?: boolean
}

export interface IExternalMethod {
	name: string
	signature?: string
	deprecated?: string | boolean
}

export interface IExternalTypeDeclaration {
	packageName: string
	symbolName: string
	filePath: string
	kind: 'interface' | 'type' | 'class' | 'enum' | 'unknown'
	deprecated?: string | boolean
	fields: IExternalField[]
	methods?: IExternalMethod[]
	rawSnippet?: string
}

export type TConfidence = 'resolved' | 'inferred' | 'dynamic'

export interface IGraphNode {
	id: string
	filePath: string
	symbolName?: string
	kind: string
	confidence?: TConfidence
	uses: Set<string>
	usedBy: Set<string>
	metadata?: Record<string, any>
}

export interface IProjectGraph {
	nodes: Map<string, IGraphNode>
	addNode(node: IGraphNode): void
	addEdge(sourceId: string, targetId: string, confidence?: TConfidence): void
	getNode(id: string): IGraphNode | undefined
	findNodesBySymbol(symbolName: string): IGraphNode[]
	findNodesByFile(filePath: string): IGraphNode[]
}

export interface ISkippedExtensionStats {
	vue: number
	tsJs: number
	scssCss: number
	sqlPrisma: number
	todoMd: number
	other: number
}

export interface ISkippedStats {
	gitignore: number
	denylist: number
	binary: number
	oversized: number
	extensions: ISkippedExtensionStats
}

export interface IMemoryStats {
	filesBytes: number
	graphBytes: number
	externalTypesBytes: number
	heapUsed: number
	heapTotal: number
	rss: number
}

export interface IWorkspaceIndexStats {
	coldMs: number
	warmMs: number
	prewarmedAt?: number
	lastSyncedAt: number
	syncCount: number
	mutationVersion?: number
	filesIndexed: number
	cached: number
	reparsed: number
	deleted: number
	skipped: ISkippedStats
	truncated?: boolean
	truncationReason?: 'maxFiles' | 'timeout'
	memory: IMemoryStats
}

export interface IWorkspaceIndex {
	root: string
	stats: IWorkspaceIndexStats
	files: Map<string, IFileRecord>
	graph: IProjectGraph
	externalTypes: Map<string, IExternalTypeDeclaration>
	packageVersions: Map<string, string>
	gitCache?: IWorkspaceGitCache
	activePlugins?: IActivePluginInfo[]
	enrichers?: IWorkspaceEnricher[]
	enricherSignature?: string
}
