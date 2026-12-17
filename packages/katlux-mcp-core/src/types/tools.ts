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


