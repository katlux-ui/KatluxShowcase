// ============================================================================
// Tool, Execution & Server Mode Types
// ============================================================================

export type CoreInspectScope =
	| 'overview'
	| 'stats'
	| 'components'
	| 'types'
	| 'sql'
	| 'slice'
	| 'diff'
	| 'tests'
	| 'files'

export type InspectProjectScope = CoreInspectScope | 'providers' | 'presets' | (string & {})

export interface IInspectProjectArgs {
	/** Inspection scope ('overview' | 'stats' | 'components' | 'types' | 'sql' | 'slice' | 'diff' | 'tests' | 'files', plus plugin scopes such as 'providers' | 'presets'). Default 'overview'. */
	scope?: InspectProjectScope
	/** Keyword, entity, page, component, CSS class/token, DB table, relative path, glob/literal query for 'files', or git ref/range/target for 'diff'. Required for 'slice'. */
	target?: string
	/** If true (with target), includes exact source snippet with line numbers (via safeReadFile + redaction). Default: false. */
	includeCode?: boolean
	/** If true (with target), runs on-demand git log for matched files and lists linked tasks. Default: false. */
	includeGit?: boolean
	/** Max items before truncation (bounded by tiered ~900–2400 token cap; configurable via KATLUX_MCP_BUDGET). */
	limit?: number
	/** Pagination offset index for list scopes (default: 0). */
	offset?: number
	/** 'text' (default, compact) | 'json' (programmatic) */
	format?: 'text' | 'json'
	/** Project root; validated by assertInspectableRoot. */
	cwd?: string
}

export interface IMcpBatchCall {
	tool: string
	args: Record<string, unknown>
}

export interface IMcpBatchArgs {
	calls: IMcpBatchCall[]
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

export type TMcpMode = 'standard' | 'local'

export type TTokenBudgetProfile = 'compact' | 'balanced' | 'max'

export interface IInspectBudgetConfig {
	profile: TTokenBudgetProfile
	/** Summary/map scopes ('overview', 'stats', 'sql') character cap (~900 tokens in balanced). */
	summaryChars: number
	/** Structural/graph scopes ('slice', 'diff', 'tests', 'components', 'providers', 'presets', 'types') without code (~1500 tokens in balanced). */
	structuralChars: number
	/** Code-carrying queries (includeCode: true) character cap (~2400 tokens in balanced, below IDE spill ceiling). */
	codeChars: number
	/** Default max lines extracted per symbol snippet when includeCode: true. */
	maxSnippetLines: number
	/** Max lines extracted per symbol snippet when limit <= 3 (focused lookup). */
	narrowSnippetLines: number
}

export interface ICollectRelatedTestsOptions {
	directFileMatches?: Set<string>
	targetLower?: string
}

export interface IWorkspaceFSOptions {
	/**
	 * When true, skips the top-level `assertSafeWorkspace` project-signal / pinned-root gate
	 * (for internal scanner modules whose caller already validated `root`, or unit-test fixtures)
	 * while still enforcing full `resolveConfined` symlink, traversal, ADS, UNC, and denylist confinement.
	 */
	trustedRoot?: boolean
}

export interface ISafeExecOptions {
	/** Allowlisted executable name ('npm'). */
	command: 'npm'
	/** Argument vector passed directly via execFileSync without a shell. */
	args: string[]
	/** Target directory; must canonicalize strictly to the pinned workspace root. */
	cwd?: string
	/** Strict execution timeout in ms (clamped to MAX_SAFE_EXEC_TIMEOUT_MS). */
	timeoutMs?: number
	/** Max stdio buffer in bytes (clamped to MAX_SAFE_EXEC_BUFFER). */
	maxBuffer?: number
	/** Allowed npm script names (defaults to ['ai:check', 'ai:test']). */
	allowedScripts?: readonly string[]
	/** Optional sliding-window rate limit override (clamped to DEFAULT_SAFE_EXEC_RATE_LIMIT). */
	maxCallsInWindow?: number
	/** Optional sliding-window duration in ms (clamped to DEFAULT_SAFE_EXEC_RATE_WINDOW_MS). */
	rateWindowMs?: number
}

export interface ISafeExecBatchState {
	count: number
}

export interface ISafeExecResult {
	ok: boolean
	stdout: string
	stderr: string
	timedOut?: boolean
	rateLimited?: boolean
	securityBlocked?: boolean
	errorMessage?: string
}

// ============================================================================
// Plugin & Host Types
// ============================================================================

export interface IActivePluginInfo {
	id: string
	packageName: string
	version: string
	active: boolean
	statusReason?: string
	tools: string[]
	scopes?: string[]
	guidance?: string[]
}

export interface IMcpPluginTool {
	name: string
	description: string
	inputSchema: Record<string, unknown>
	annotations?: {
		title?: string
		readOnlyHint?: boolean
		destructiveHint?: boolean
		idempotentHint?: boolean
		openWorldHint?: boolean
	}
}

export interface IMcpHostContext {
	cwd: string
	mode?: TMcpMode
	allowExec?: boolean
	activePlugins: IActivePluginInfo[]
	getWorkspaceIndex: (root?: string) => Promise<IWorkspaceIndex>
	clearWorkspaceIndexCache: (root?: string) => void
}

export interface IWorkspaceEnricher {
	id: string
	/** Optional predicate allowing a plugin to disable itself for non-matching workspaces (e.g. non-Katlux repos). */
	isActiveForWorkspace?: (root: string) => boolean
	/** Enriches Layer 1 file facts during workspace scanning without Core containing domain-specific manifests. */
	enrichFileFacts?: (
		relPath: string,
		content: string,
		facts: IFileFacts,
		ctx: { root: string; packageCache?: Map<string, string> }
	) => void
	/** Enriches Layer 2 ProjectGraph with plugin-specific nodes and edges. */
	enrichGraph?: (index: IWorkspaceIndex) => void
	/** Optional extra fields/lines surfaced in `scope: 'overview'`. */
	getOverviewExtras?: (index: IWorkspaceIndex) => {
		packages?: Record<string, string>
		counts?: Record<string, number>
		summaryLines?: string[]
	} | undefined
	/** Optional custom `katlux_inspect_project` scope handler (e.g. 'providers', 'presets'). */
	inspectScope?: (
		scope: string,
		index: IWorkspaceIndex,
		args: IInspectProjectArgs
	) => string | undefined
	/** Scope names contributed by this enricher to `katlux_inspect_project`. */
	contributedScopes?: string[]
}

export interface IMcpPlugin {
	id: string
	name: string
	version: string
	description?: string
	/** Optional predicate allowing a plugin to disable itself for non-matching workspaces. */
	isActiveForWorkspace?: (root: string) => boolean
	/** Returns MCP tool definitions exposed by this plugin for the active workspace. */
	getTools?: (ctx: IMcpHostContext) => IMcpPluginTool[]
	/** Handles tool invocation for tools owned by this plugin. Returns null if not handled. */
	handleTool?: (
		name: string,
		args: Record<string, unknown>,
		ctx: IMcpHostContext
	) => Promise<IMcpToolResult | null> | IMcpToolResult | null
	/** Optional workspace AST/graph enricher attached to Core's scanner and inspector. */
	enricher?: IWorkspaceEnricher
	/** Concise guidance bullets surfaced by Core to direct AI assistants on when to call this plugin's tools. */
	getGuidance?: (root: string) => string[]
}

export type TMcpPluginFactory = () => IMcpPlugin

// ============================================================================
// Git Execution, Semantic Diff & Cache Types
// ============================================================================

export type TGitUnavailableReason =
	| 'not-a-repo'
	| 'git-missing'
	| 'timeout'
	| 'invalid-ref'
	| 'ref-not-found'
	| 'error'

export interface IRunGitOptions {
	timeoutMs?: number
	maxBuffer?: number
	env?: Record<string, string | undefined>
}

export interface IGitRunResult {
	ok: boolean
	stdout: string
	stderr?: string
	reason?: TGitUnavailableReason
	errorMessage?: string
}

export interface IDiffHunk {
	oldStart: number
	oldCount: number
	newStart: number
	newCount: number
	lines: string[]
}

export type TDiffFileStatus = 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked'

export interface IDiffFileEntry {
	path: string
	oldPath?: string
	status: TDiffFileStatus
	added: number
	removed: number
	isBinary?: boolean
}

export type TDiffChangeKind =
	| 'added'
	| 'added-export'
	| 'removed'
	| 'removed-export'
	| 'renamed'
	| 'body'
	| 'signature'
	| 'members'
	| 'options'
	| 'apiUrl'
	| 'props'
	| 'slots'
	| 'events'
	| 'binding'
	| 'columns'
	| 'route'

export interface IDiffSymbolChange {
	id: string
	name: string
	kind: string
	change: TDiffChangeKind
	lineStart?: number
	lineEnd?: number
	added?: number
	removed?: number
	signatureBefore?: string
	signatureAfter?: string
	detail?: string
	stillImportedBy?: string[]
	hunkSnippet?: string
	codeLang?: 'vue' | 'ts'
}

export interface IDiffFileResult {
	path: string
	oldPath?: string
	status: TDiffFileStatus
	added: number
	removed: number
	symbols: IDiffSymbolChange[]
}

export interface IDiffImpactEntry {
	id: string
	usedBy: string[]
	uses: string[]
	sinceRemoved?: boolean
}

export interface IDiffCommitSummary {
	sha: string
	shortSha: string
	subject: string
	linkedTasks: string[]
	filesCount: number
}

export interface ISemanticDiffResult {
	ref: string
	available: boolean
	reason?: TGitUnavailableReason
	unavailableMessage?: string
	files: IDiffFileResult[]
	impact: IDiffImpactEntry[]
	linkedTasks: string[]
	commits?: IDiffCommitSummary[]
	skipped: {
		denylisted: number
		binary: number
		oversized: number
	}
	truncated: boolean
}

export interface IWorkingTreeDiffCacheEntry {
	headSha: string | null
	indexMtimeMs: number
	indexSize: number
	lastSyncedAt: number
	mutationVersion: number
	result: ISemanticDiffResult
}

export interface IWorkspaceGitCache {
	workingTree: Map<'working' | 'staged', IWorkingTreeDiffCacheEntry>
	commitDiffs: Map<string, ISemanticDiffResult>
}

// ============================================================================
// Project Introspection & Graph Types
// ============================================================================

export type TFileKind =
	| 'vue-page'
	| 'vue-component'
	| 'provider'
	| 'composable'
	| 'server-route'
	| 'sql'
	| 'prisma'
	| 'type-declaration'
	| 'locale'
	| 'config'
	| 'doc'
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

export interface IStyleSymbolLocation {
	name: string
	line: number
	scoped?: boolean
	isDeepOrGlobal?: boolean
}

export interface IStyleRefLocation {
	filePath: string
	line: number
	scoped?: boolean
	isDeepOrGlobal?: boolean
}

export interface IStyleDiagnostic {
	kind: 'undefined-token' | 'unused-scoped-class' | 'undefined-scss-var' | 'undefined-mixin'
	name: string
	filePath: string
	line: number
	message: string
}

export interface IStyleAnalysisOptions {
	startLineOffset?: number
	scoped?: boolean
	lang?: string
	isScss?: boolean
	deadlineMs?: number
}

export interface IStyleFact {
	lineStart?: number
	lineEnd?: number
	scoped?: boolean
	lang?: string
	classes?: string[]
	tokens?: string[]
	importedFiles?: string[]
	definedClasses?: IStyleSymbolLocation[]
	usedClasses?: IStyleSymbolLocation[]
	definedTokens?: IStyleSymbolLocation[]
	usedTokens?: IStyleSymbolLocation[]
	definedScssVars?: IStyleSymbolLocation[]
	usedScssVars?: IStyleSymbolLocation[]
	definedMixins?: IStyleSymbolLocation[]
	usedMixins?: IStyleSymbolLocation[]
}

export interface IProviderFact {
	name: string
	type: string
	genericType?: string
	options?: Record<string, unknown>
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

export interface IRouteContract {
	bodyType?: string
	bodyFields?: string[]
	queryType?: string
	queryParams?: string[]
	pathParams?: string[]
	zodSchemas?: string[]
	responseType?: string
	statusCodes?: number[]
}

export interface IRouteFact {
	path: string
	method?: string
	framework?: 'nuxt' | 'hono' | 'express' | 'fastify'
	lineStart?: number
	lineEnd?: number
	isCatchAll?: boolean
	usesDataFilter?: boolean
	filterImports?: string[]
	contract?: IRouteContract
}

export interface IHttpCallFact {
	callee: '$fetch' | 'useFetch' | 'useLazyFetch' | 'useAsyncData' | 'useLazyAsyncData' | 'fetch' | 'axios'
	url: string
	method?: string
	callerName?: string
	lineStart: number
	lineEnd: number
	isDynamic?: boolean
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
	newColumnName?: string
	direction?: 'up' | 'down'
	isNullable?: boolean
	isUnique?: boolean
	references?: string
}

export type TMigrationRunner = 'sql' | 'drizzle' | 'knex' | 'supabase' | 'typeorm'

export interface IDatabaseIndexFact {
	name: string
	tableName: string
	columns: string[]
	unique?: boolean
	method?: string
	isPartial?: boolean
	filePath: string
	line: number
}

export interface IDatabaseEnumFact {
	name: string
	values: string[]
	filePath: string
	lineStart: number
	lineEnd?: number
}

export interface IDatabaseTriggerFact {
	name: string
	tableName: string
	timing?: string
	events?: string[]
	functionName?: string
	filePath: string
	line: number
}

export interface IDatabaseRlsPolicyFact {
	name: string
	tableName: string
	command?: string
	roles?: string[]
	permissive?: boolean
	filePath: string
	line: number
}

export interface IMigrationLineageStep {
	direction: 'up' | 'down'
	filePath: string
	lineStart?: number
	lineEnd?: number
	runner: TMigrationRunner
	operations: string[]
}

export interface IMigrationFact {
	id: string
	numericPrefix?: string
	name: string
	filePath: string
	runner: TMigrationRunner
	direction: 'up' | 'down' | 'both'
	up?: IMigrationLineageStep
	down?: IMigrationLineageStep
	tablesCreated?: string[]
	tablesAltered?: string[]
	tablesDropped?: string[]
}

export interface IMigrationTimelineEntry {
	order: number
	id: string
	numericPrefix?: string
	name: string
	runner: TMigrationRunner
	filePath: string
	up?: IMigrationLineageStep
	down?: IMigrationLineageStep
	tablesCreated: string[]
	tablesAltered: string[]
	tablesDropped: string[]
}

export interface IEffectiveTableSchema extends IDatabaseTableFact {
	filePath: string
	appliedMigrations: string[]
	droppedIn?: string
	rlsEnabled?: boolean
	indexFacts?: IDatabaseIndexFact[]
	triggers?: IDatabaseTriggerFact[]
	policies?: IDatabaseRlsPolicyFact[]
}

export type TDatabaseDriftKind =
	| 'missing-in-migrations'
	| 'missing-in-orm'
	| 'missing-column-in-sql'
	| 'missing-column-in-orm'
	| 'type-mismatch'
	| 'nullability-mismatch'

export interface IDatabaseDriftWarning {
	kind: TDatabaseDriftKind
	tableName: string
	columnName?: string
	ormSource?: IDatabaseTableFact['source']
	ormFilePath?: string
	sqlFilePath?: string
	ormType?: string
	sqlType?: string
	message: string
}

export interface IWorkspaceDatabaseSummary {
	migrations: IMigrationTimelineEntry[]
	effectiveTables: IEffectiveTableSchema[]
	indexes: IDatabaseIndexFact[]
	enums: IDatabaseEnumFact[]
	triggers: IDatabaseTriggerFact[]
	policies: IDatabaseRlsPolicyFact[]
	driftWarnings: IDatabaseDriftWarning[]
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
	source: 'drizzle' | 'prisma' | 'kysely' | 'typeorm' | 'sequelize' | 'mongoose' | 'sql' | 'knex' | 'firestore' | 'supabase' | 'dynamodb' | 'redis'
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
	kind: 'class' | 'interface' | 'type' | 'enum' | 'function' | 'computed' | 'watch'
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

export type TTestKind = 'unit' | 'e2e' | 'bdd' | 'bdd-steps'

export type TTestRunner =
	| 'vitest'
	| 'jest'
	| 'playwright'
	| 'playwright-bdd'
	| 'cucumber'
	| 'cypress'
	| 'unknown'

export interface ITestBlockFact {
	kind: 'describe' | 'it' | 'test'
	title: string
	lineStart: number
	lineEnd: number
	parentTitle?: string
	modifier?: 'only' | 'skip' | 'todo' | 'each'
	children?: ITestBlockFact[]
}

export type TBddStepKeyword = 'Given' | 'When' | 'Then' | 'And' | 'But'

export interface IBddStepMatchedDefinition {
	filePath: string
	lineStart: number
	lineEnd: number
	keyword: 'Given' | 'When' | 'Then' | 'Step'
	pattern: string
}

export interface IBddStepUsage {
	keyword: TBddStepKeyword
	resolvedKeyword: 'Given' | 'When' | 'Then'
	text: string
	line: number
	matchedDefinition?: IBddStepMatchedDefinition
}

export interface IBddScenarioFact {
	kind: 'background' | 'scenario' | 'scenario-outline'
	title: string
	lineStart: number
	lineEnd: number
	tags: string[]
	steps: IBddStepUsage[]
}

export interface IBddFeatureFact {
	title: string
	lineStart: number
	lineEnd: number
	tags: string[]
	scenarios: IBddScenarioFact[]
}

export interface IBddStepDefinitionFact {
	keyword: 'Given' | 'When' | 'Then' | 'Step'
	pattern: string
	isRegex: boolean
	regexFlags?: string
	parameters: string[]
	lineStart: number
	lineEnd: number
	referencedRoutes?: string[]
	referencedComponents?: string[]
}

export interface ITestFileFact {
	testKind: TTestKind
	runner: TTestRunner
	blocks?: ITestBlockFact[]
	feature?: IBddFeatureFact
	stepDefinitions?: IBddStepDefinitionFact[]
	mountedComponents?: string[]
	visitedRoutes?: string[]
}

export interface IUnmatchedBddStep {
	featureFile: string
	scenarioTitle: string
	scenarioLine: number
	keyword: TBddStepKeyword
	resolvedKeyword: 'Given' | 'When' | 'Then'
	text: string
	line: number
}

export interface IWorkspaceTestSummary {
	detectedRunners: TTestRunner[]
	totalTestFiles: number
	unitFiles: number
	e2eFiles: number
	bddFeatureFiles: number
	bddStepFiles: number
	totalTestCases: number
	totalBddScenarios: number
	totalStepDefinitions: number
	unmatchedBddSteps: IUnmatchedBddStep[]
	untestedSourceFiles: string[]
	coverageBySource: Map<string, string[]>
	sourcesByTest: Map<string, string[]>
}

export interface IProvideInjectFact {
	key: string
	line: number
	isSymbol?: boolean
}

export interface ILocaleKeyFact {
	key: string
	locale: string
	lineStart: number
	lineEnd: number
}

export interface II18nCallFact {
	key: string
	line: number
	isDynamic: boolean
}

export interface IWorkspaceI18nLocation {
	filePath: string
	locale: string
	lineStart: number
	lineEnd: number
}

export interface IWorkspaceI18nSummary {
	locales: string[]
	keys: Map<string, IWorkspaceI18nLocation[]>
}

export interface ICallSiteFact {
	callee: string
	receiver?: string
	callerName?: string
	callerClass?: string
	lineStart: number
	lineEnd: number
}

export interface IGraphCallSiteRef {
	targetId: string
	lineStart: number
	lineEnd: number
}

export interface IGraphCallerRef {
	sourceId: string
	lineStart: number
	lineEnd: number
}

export type TPackageDependencyKind = 'dependencies' | 'devDependencies' | 'peerDependencies'

export interface IPackageDependencyFact {
	name: string
	versionRange: string
	kind: TPackageDependencyKind
	line?: number
}

export interface IPackageScriptFact {
	name: string
	command: string
	line?: number
}

export interface IPackageManifestFact {
	name?: string
	version?: string
	private?: boolean
	workspaces?: string[]
	dependencies: IPackageDependencyFact[]
	devDependencies: IPackageDependencyFact[]
	peerDependencies: IPackageDependencyFact[]
	scripts: IPackageScriptFact[]
}

export interface IPackageDeclarationLocation {
	manifestPath: string
	packageName?: string
	kind: TPackageDependencyKind
	versionRange: string
	line?: number
}

export interface IPackageUsageLocation {
	filePath: string
	specifiers: string[]
	isTypeOnly?: boolean
}

export interface IPackageDiagnostic {
	kind: 'missing-dependency' | 'unused-dependency'
	packageName: string
	manifestPath?: string
	filePath?: string
	line?: number
	depKind?: TPackageDependencyKind
	message: string
}

export interface ICircularImportChain {
	files: string[]
	message: string
}

export interface IWorkspacePackageManifestSummary {
	manifestPath: string
	name?: string
	version?: string
	scripts: IPackageScriptFact[]
	dependencyCount: number
}

export interface IWorkspacePackageSummary {
	manifests: IWorkspacePackageManifestSummary[]
	scripts: Array<IPackageScriptFact & { manifestPath: string }>
	missingDependencies: IPackageDiagnostic[]
	unusedDependencies: IPackageDiagnostic[]
	circularImports: ICircularImportChain[]
}

export interface IFileFacts {
	kind: TFileKind
	components?: string[]
	componentUsages?: IComponentUsageFact[]
	katluxComponents?: string[]
	declaredProps?: string[]
	declaredEmits?: string[]
	declaredSlots?: string[]
	templateRange?: [number, number]
	scriptRange?: [number, number]
	scriptIsSetup?: boolean
	styleRanges?: Array<[number, number]>
	providers?: IProviderFact[]
	routes?: IRouteFact[]
	httpCalls?: IHttpCallFact[]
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
		indexes?: IDatabaseIndexFact[]
		enums?: IDatabaseEnumFact[]
		triggers?: IDatabaseTriggerFact[]
		policies?: IDatabaseRlsPolicyFact[]
		migration?: IMigrationFact
	}
	types?: ITypeFact[]
	callSites?: ICallSiteFact[]
	receiverTypes?: Record<string, string>
	autoImportedCalls?: string[]
	provides?: IProvideInjectFact[]
	injects?: IProvideInjectFact[]
	localeKeys?: ILocaleKeyFact[]
	i18nCalls?: II18nCallFact[]
	todoTasks?: string[]
	referencedFiles?: string[]
	annotations?: IAnnotationFact[]
	packageManifest?: IPackageManifestFact
	test?: ITestFileFact
}

export interface IFileRecord {
	filePath: string
	mtimeMs: number
	size: number
	lineCount?: number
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

export interface IGraphNodeMetadata {
	key?: string
	provides?: Array<{ filePath: string; line: number }>
	injects?: Array<{ filePath: string; line: number }>
	lineStart?: number
	lineEnd?: number
	deprecated?: string | boolean
	signature?: string
	members?: IProjectMember[]
	isKatluxConnected?: boolean
	source?: IDatabaseTableFact['source']
	columns?: IDatabaseColumn[]
	alterations?: IDatabaseAlteration[]
	seedInsertsCount?: number
	path?: string
	method?: string
	framework?: IRouteFact['framework']
	usesDataFilter?: boolean
	filterImports?: string[]
	contract?: IRouteContract
	callSites?: IGraphCallSiteRef[]
	callers?: IGraphCallerRef[]
	styleKind?: 'token' | 'class' | 'scss-var' | 'scss-mixin'
	styleDefinedIn?: IStyleRefLocation[]
	styleUsedIn?: IStyleRefLocation[]
	styleDiagnostics?: IStyleDiagnostic[]
	packageName?: string
	packageDeclarations?: IPackageDeclarationLocation[]
	packageUsedIn?: IPackageUsageLocation[]
	packageDiagnostics?: IPackageDiagnostic[]
	circularImportChains?: ICircularImportChain[]
	[key: string]: unknown
}

export interface IGraphNode {
	id: string
	filePath: string
	symbolName?: string
	kind: string
	confidence?: TConfidence
	uses: Set<string>
	usedBy: Set<string>
	metadata?: IGraphNodeMetadata
}

export interface IProjectGraph {
	nodes: Map<string, IGraphNode>
	addNode(node: IGraphNode): void
	addEdge(sourceId: string, targetId: string, confidence?: TConfidence): void
	removeNode?(id: string): void
	removeEdge?(sourceId: string, targetId: string): void
	getNode(id: string): IGraphNode | undefined
	findNodesBySymbol(symbolName: string): IGraphNode[]
	findNodesByFile(filePath: string): IGraphNode[]
}

export interface IGraphPatchDelta {
	changedFiles?: string[]
	deletedFiles?: string[]
	renamedFiles?: Array<{ from: string; to: string }>
}

export interface IGraphPatchResult {
	mode: 'incremental' | 'full-rebuild'
	patchedFiles: string[]
	removedFiles: string[]
	graph: IProjectGraph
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
	lastSyncMode?: 'cold' | 'watcher-clean' | 'watcher-dirty' | 'batch-coalesced' | 'mtime-delta'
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
	textIndex?: Map<string, string>
	graph: IProjectGraph
	externalTypes: Map<string, IExternalTypeDeclaration>
	packageVersions: Map<string, string>
	gitCache?: IWorkspaceGitCache
	testSummary?: IWorkspaceTestSummary
	i18nSummary?: IWorkspaceI18nSummary
	databaseSummary?: IWorkspaceDatabaseSummary
	packageSummary?: IWorkspacePackageSummary
	activePlugins?: IActivePluginInfo[]
	enrichers?: IWorkspaceEnricher[]
	enricherSignature?: string
}
