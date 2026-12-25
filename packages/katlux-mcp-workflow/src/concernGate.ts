import type {
	IConcernAnalysisResult,
	ICriterionCluster,
	IParsedTask,
	ISubsystemRef,
	ITaskCriterion
} from '@katlux/mcp-workflow/types'

export const MAX_CRITERIA_GATE = 6
export const MAX_SCOPE_FILES_GATE = 8
export const MAX_PRIMARY_SUBSYSTEMS_GATE = 2

const KNOWN_FILE_EXT_SET = new Set([
	'ts',
	'tsx',
	'mts',
	'cts',
	'js',
	'mjs',
	'cjs',
	'vue',
	'json',
	'scss',
	'sass',
	'css',
	'html',
	'md',
	'yml',
	'yaml',
	'toml',
	'sql',
	'sh',
	'py',
	'go',
	'rs',
	'java',
	'rb',
	'php',
	'txt',
	'svg',
	'png',
	'feature',
	'lock'
])

const STOPWORDS = new Set([
	'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'onto', 'upon', 'over', 'under',
	'when', 'while', 'where', 'which', 'instead', 'rather', 'than', 'only', 'also', 'both', 'each',
	'all', 'any', 'more', 'less', 'new', 'old', 'existing', 'without', 'across', 'between', 'before',
	'after', 'during', 'through', 'not', 'are', 'was', 'were', 'been', 'being', 'have', 'has', 'had',
	'does', 'did', 'can', 'could', 'should', 'would', 'will', 'may', 'might', 'must', 'remain',
	'remains', 'stay', 'stays', 'become', 'such', 'like', 'using', 'via', 'per', 'their', 'they',
	'them', 'then', 'there', 'here', 'still', 'just', 'well', 'very', 'even', 'non', 'addition',
	// Generic task verbs & structural words
	'add', 'added', 'adding', 'fix', 'fixed', 'fixing', 'update', 'updated', 'updating',
	'remove', 'removed', 'removing', 'delete', 'deleted', 'create', 'created', 'implement',
	'implemented', 'refactor', 'refactored', 'support', 'supported', 'handle', 'handled',
	'ensure', 'ensured', 'verify', 'verified', 'check', 'checked', 'checks', 'pass', 'passes',
	'passing', 'make', 'use', 'used', 'keep', 'return', 'returns', 'allow', 'allows', 'prevent',
	'prevents', 'block', 'blocks', 'blocked', 'reject', 'rejects', 'enforce', 'enforces',
	'enable', 'disable', 'move', 'clean', 'cleanup', 'review', 'audit', 'extend', 'mark', 'pin',
	'fail', 'fails', 'failing', 'run', 'running', 'ran', 'warn', 'warns', 'exit', 'exits',
	'report', 'reporting', 'sync', 'document', 'documented', 'docs', 'documentation',
	'unit', 'test', 'tests', 'testing', 'spec', 'specs', 'file', 'files', 'code', 'line', 'lines',
	'error', 'errors', 'warning', 'warnings', 'issue', 'issues', 'bug', 'bugs', 'feature',
	'change', 'changes', 'task', 'tasks', 'case', 'cases', 'edge', 'valid', 'invalid',
	'dual', 'positive', 'negative', 'behavior', 'behaviour', 'clearly', 'silently', 'accurately',
	'accurate', 'properly', 'correctly', 'strictly', 'directly', 'explicitly', 'completely'
])

const VERIFICATION_ONLY_WORDS = new Set([
	'npm', 'pnpm', 'yarn', 'bun', 'run', 'ai', 'check', 'checks', 'test', 'tests', 'testing',
	'unit', 'e2e', 'bdd', 'vitest', 'playwright', 'jest', 'typecheck', 'tsc', 'lint', 'eslint',
	'build', 'verify', 'verified', 'pass', 'passes', 'passing', 'clean', 'cleanly', 'all',
	'suite', 'suites', 'full', 'existing', 'affected', 'ensure', 'and', 'or', 'no', 'zero',
	'regressions', 'regression', 'errors', 'error', 'warnings', 'warning'
])

const SRC_LAYER_DIRS = new Set([
	'types', 'utils', 'util', 'helpers', 'helper', 'shared', 'common', 'constants',
	'config', 'interfaces', 'models', 'services', 'controllers', 'routes', 'middleware',
	'composables', 'components', 'hooks', 'stores', 'runtime', 'tools', 'formatters'
])

const TITLE_ACTION_VERBS = new Set([
	'add', 'adjust', 'align', 'archive', 'audit', 'automate', 'bind', 'bound', 'build', 'bump',
	'centralize', 'change', 'clean', 'configure', 'consolidate', 'convert', 'create', 'decouple',
	'deduplicate', 'delete', 'deprecate', 'disable', 'document', 'drop', 'emit', 'enable',
	'enforce', 'ensure', 'export', 'expose', 'extend', 'extract', 'fail', 'filter', 'fix',
	'format', 'guard', 'harden', 'implement', 'improve', 'index', 'inject', 'integrate',
	'isolate', 'limit', 'link', 'mark', 'migrate', 'modify', 'move', 'normalize', 'optimize',
	'parse', 'persist', 'pin', 'preserve', 'prevent', 'promote', 'redesign', 'reduce',
	'refactor', 'register', 'reject', 'remove', 'render', 'rename', 'repair', 'replace',
	'resolve', 'respect', 'restrict', 'review', 'rewrite', 'route', 'sanitize', 'scan',
	'secure', 'set', 'simplify', 'split', 'standardize', 'strip', 'style', 'support', 'sync',
	'test', 'track', 'trim', 'unify', 'update', 'upgrade', 'validate', 'verify', 'wire', 'wrap'
])

const GENERIC_COMPONENT_TOKENS = new Set(['none', 'n/a', 'all', 'root', 'repo', 'repository', 'general', 'core'])

function stripLineSuffix(raw: string): string {
	return raw.replace(/:L?\d+(?:[-–]\d+)?$/i, '').replace(/[),.;:'"`]+$/, '').replace(/^\.\//, '')
}

function isLikelyFilePath(candidate: string): boolean {
	if (!candidate || candidate.includes(' ') || candidate.includes('://')) return false
	if (/^v?\d+\.\d+/i.test(candidate)) return false
	const clean = stripLineSuffix(candidate)
	const dotIdx = clean.lastIndexOf('.')
	if (dotIdx <= 0 || dotIdx === clean.length - 1) return false
	const ext = clean.slice(dotIdx + 1).toLowerCase()
	if (clean.includes('/')) {
		return /^[a-z][a-z0-9]{0,5}$/.test(ext)
	}
	return KNOWN_FILE_EXT_SET.has(ext)
}

/**
 * Extracts deduplicated file references from task text (both backticked and bare slash paths).
 */
export function extractReferencedFiles(sources: string[]): string[] {
	const files = new Set<string>()
	const backtickRegex = /`([^`\r\n]+)`/g
	const barePathRegex = /(?:^|[\s(`'"[,])((?:\.?\/)?[a-zA-Z0-9_@.-]+(?:\/[a-zA-Z0-9_@.-]+)+\.[a-z][a-z0-9]{0,5})(?::L?\d+(?:-\d+)?)?(?=$|[\s)`'"\],;:])/g

	for (const source of sources) {
		if (!source) continue
		let m: RegExpExecArray | null
		backtickRegex.lastIndex = 0
		while ((m = backtickRegex.exec(source)) !== null) {
			const clean = stripLineSuffix(m[1].trim())
			if (isLikelyFilePath(clean)) files.add(clean)
		}
		barePathRegex.lastIndex = 0
		while ((m = barePathRegex.exec(source)) !== null) {
			const clean = stripLineSuffix(m[1].trim())
			if (isLikelyFilePath(clean)) files.add(clean)
		}
	}

	return Array.from(files)
}

function classifyWorkspacePathSubsystem(rawPath: string): ISubsystemRef | null {
	const clean = rawPath.replace(/^\.\//, '').replace(/^\/+/, '').replace(/\/+$/, '')
	if (!clean) return null
	const parts = clean.split('/').filter(Boolean)
	if (parts.length === 0) return null
	const root = parts[0].toLowerCase()

	if (root === 'packages' || root === 'services' || root === 'libs' || root === 'modules') {
		if (parts.length < 2 || parts[1] === '*' || parts[1] === '**') return null
		const name = parts[1].toLowerCase()
		const prefix = root === 'packages' ? 'pkg' : root.slice(0, -1)
		return { key: `${prefix}:${name}`, label: `${parts[0]}/${parts[1]}`, role: 'primary' }
	}

	if (root === 'apps') {
		if (parts.length < 2 || parts[1] === '*' || parts[1] === '**') return null
		const appName = parts[1].toLowerCase()
		const sub = (parts[2] || '').toLowerCase()
		const isDocFile = clean.toLowerCase().endsWith('.md')
		if (sub === 'pages' || sub === 'docs' || sub === 'content' || isDocFile) {
			return { key: `doc:apps/${appName}`, label: `${parts[0]}/${parts[1]}/${parts[2] || ''}`.replace(/\/$/, ''), role: 'doc-companion' }
		}
		if (sub === 'tests' || sub === 'test' || sub === '__tests__' || sub === 'e2e' || sub === 'bdd') {
			return { key: `test:apps/${appName}`, label: `${parts[0]}/${parts[1]}/${parts[2]}`, role: 'test-companion' }
		}
		return { key: `app:${appName}`, label: `${parts[0]}/${parts[1]}`, role: 'primary' }
	}

	if (root === 'scripts') return { key: 'area:scripts', label: 'scripts/', role: 'primary' }
	if (root === 'todo') return { key: 'area:todo', label: 'todo/', role: 'primary' }
	if (root === '.github') return { key: 'area:ci', label: '.github/', role: 'primary' }
	if (root === 'docs' || root === '.agents') return { key: `doc:${root}`, label: `${parts[0]}/`, role: 'doc-companion' }

	if (root === 'tests' || root === 'test' || root === '__tests__' || root === 'e2e' || root === 'bdd') {
		const sub = parts[1] && !parts[1].includes('.') && parts[1] !== '*' && parts[1] !== '**'
			? parts[1].toLowerCase()
			: 'root'
		return { key: `test:${root === 'e2e' || root === 'bdd' ? root : sub}`, label: `${parts[0]}/${sub === 'root' ? '' : sub}`, role: 'test-companion' }
	}

	if (root === 'src') {
		if (parts.length < 2) return { key: 'src:root', label: 'src/', role: 'primary' }
		const seg = parts[1]
		if (seg.includes('.') || seg === '*' || seg === '**') {
			return { key: 'src:root', label: 'src/', role: 'primary' }
		}
		return { key: `src:${seg.toLowerCase()}`, label: `src/${seg}`, role: 'primary' }
	}

	return null
}

function addSubsystemRef(map: Map<string, ISubsystemRef>, ref: ISubsystemRef): void {
	if (!map.has(ref.key)) {
		map.set(ref.key, ref)
	}
}

/**
 * Extracts normalized subsystem references from text fields and `task.component`.
 * Unifies `@scope/pkg` names with matching `packages/<scope>-<pkg>` or `packages/<pkg>` directories.
 */
export function extractSubsystemRefs(sources: string[], componentField?: string): ISubsystemRef[] {
	const refs = new Map<string, ISubsystemRef>()
	const scopedPackages: Array<{ raw: string; scope: string; name: string }> = []

	const pathRegex = /(?:^|[\s(`'"[,])((?:\.?\/)?(?:packages|apps|services|libs|modules|src|tests|test|__tests__|scripts|docs|todo|e2e|bdd|\.agents|\.github)(?:\/[a-zA-Z0-9_.*-]+)*\/?)(?=$|[\s)`'"\],;:])/gi
	const scopedPkgRegex = /(?:^|[\s(`'"[,])(@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*)(?=$|[\s)`'"\],;:])/gi

	const allInputs = [...sources, ...(componentField ? [componentField] : [])]

	for (const input of allInputs) {
		if (!input) continue
		let m: RegExpExecArray | null
		pathRegex.lastIndex = 0
		while ((m = pathRegex.exec(input)) !== null) {
			const classified = classifyWorkspacePathSubsystem(m[1])
			if (classified) addSubsystemRef(refs, classified)
		}
		scopedPkgRegex.lastIndex = 0
		while ((m = scopedPkgRegex.exec(input)) !== null) {
			const raw = m[1].toLowerCase()
			const [rawScope, name] = raw.slice(1).split('/')
			if (rawScope && name) {
				scopedPackages.push({ raw, scope: rawScope, name })
			}
		}
	}

	// Merge scoped package names with existing monorepo package/app keys when they match
	for (const sp of scopedPackages) {
		const candidates = [
			`pkg:${sp.scope}-${sp.name}`,
			`pkg:${sp.name}`,
			`app:${sp.name}`,
			`app:${sp.scope}-${sp.name}`,
			`service:${sp.name}`,
			`lib:${sp.name}`,
			`module:${sp.name}`
		]
		const matchedKey = candidates.find(k => refs.has(k))
		if (!matchedKey) {
			// Also promote doc:apps/<name> match only if no primary key exists, else keep distinct
			addSubsystemRef(refs, { key: `pkg:${sp.raw}`, label: sp.raw, role: 'primary' })
		}
	}

	// Parse comma/semicolon/plus-separated component metadata items (e.g. "auth, billing")
	if (componentField?.trim()) {
		const strippedParens = componentField.replace(/\([^)]*\)/g, ' ')
		const segments = strippedParens
			.split(/[,;+&]|(?:\s+\/\s+)/)
			.map(s => s.replace(/[`*]/g, '').trim())
			.filter(Boolean)

		for (const seg of segments) {
			const lower = seg.toLowerCase()
			if (GENERIC_COMPONENT_TOKENS.has(lower)) continue
			if (seg.startsWith('@') && seg.includes('/')) continue
			if (classifyWorkspacePathSubsystem(seg)) continue
			if (seg.split(/\s+/).length > 3) continue
			const key = `comp:${lower.replace(/[^a-z0-9_-]+/g, '-')}`
			// Avoid duplicating a package or area name already extracted
			const alreadyMatched = Array.from(refs.keys()).some(k => k.endsWith(`:${lower}`) || k.endsWith(`-${lower}`))
			if (!alreadyMatched) {
				addSubsystemRef(refs, { key, label: seg, role: 'primary' })
			}
		}
	}

	return Array.from(refs.values())
}

function isBoilerplateOrVerificationCriterion(text: string): boolean {
	const trimmed = text.trim()
	if (!trimmed) return true
	if (/^[a-z]?\d+$/i.test(trimmed)) return true

	const rawWords = trimmed.toLowerCase().match(/[a-z0-9_-]{2,}/g) || []
	if (rawWords.length === 0) return true
	if (trimmed.length <= 18 && rawWords.length <= 2 && !trimmed.includes('/') && !trimmed.includes('.')) {
		return true
	}

	return rawWords.every(w => VERIFICATION_ONLY_WORDS.has(w))
}

function normalizeToken(word: string): string {
	let w = word.toLowerCase()
	if (w.length > 4 && w.endsWith('ies')) {
		w = `${w.slice(0, -3)}y`
	} else if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss')) {
		w = w.slice(0, -1)
	}
	return w
}

function extractDomainTokens(text: string): string[] {
	const tokens = new Set<string>()
	// Strip file/directory paths before extracting domain keywords so shared path prefixes
	// like `packages/.../src/...` do not artificially bridge unrelated concerns.
	const withoutPaths = text.replace(/(?:^|[\s(`'"[,])(?:\.?\/)?(?:packages|apps|services|libs|modules|src|tests|test|__tests__|scripts|docs|todo|e2e|bdd|\.agents|\.github)(?:\/[a-zA-Z0-9_.*-]+)+/gi, ' ')
	const rawMatches = withoutPaths.match(/[a-zA-Z][a-zA-Z0-9_-]{1,}/g) || []

	for (const raw of rawMatches) {
		const whole = normalizeToken(raw)
		if (whole.length >= 3 && !STOPWORDS.has(whole)) {
			tokens.add(whole)
		}
		// Split camelCase and kebab/snake identifiers to capture shared root concepts (e.g. kdfIterations -> kdf, iteration)
		const parts = raw
			.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
			.split(/[_-\s]+/)
		for (const part of parts) {
			const norm = normalizeToken(part)
			if (norm.length >= 3 && !STOPWORDS.has(norm)) {
				tokens.add(norm)
			}
		}
	}

	return Array.from(tokens)
}

function tokensShareConcept(a: string[], b: string[]): boolean {
	const setB = new Set(b)
	for (const tokA of a) {
		if (setB.has(tokA)) return true
		if (tokA.length >= 5) {
			for (const tokB of b) {
				if (tokB.length >= 5 && tokA.slice(0, 5) === tokB.slice(0, 5)) {
					return true
				}
			}
		}
	}
	return false
}

function extractCriterionSubsystems(text: string, hasPrimarySubsystems: boolean): string[] {
	const refs = extractSubsystemRefs([text])
	if (hasPrimarySubsystems) {
		return refs.filter(r => r.role === 'primary').map(r => r.key)
	}
	return refs.map(r => r.key)
}

function clusterCriteria(criteria: ITaskCriterion[], hasPrimarySubsystems: boolean): {
	clusters: ICriterionCluster[]
	clustersWithExplicitTargets: number
} {
	const items = criteria
		.filter(c => !isBoilerplateOrVerificationCriterion(c.text))
		.map(c => ({
			index: c.index,
			subsystems: extractCriterionSubsystems(c.text, hasPrimarySubsystems),
			tokens: extractDomainTokens(c.text)
		}))

	if (items.length <= 1) {
		return {
			clusters: items.map(it => ({
				criteriaIndices: [it.index],
				subsystems: it.subsystems,
				tokens: it.tokens
			})),
			clustersWithExplicitTargets: items.filter(it => it.subsystems.length > 0).length
		}
	}

	const parent = items.map((_, i) => i)
	const find = (x: number): number => {
		while (parent[x] !== x) {
			parent[x] = parent[parent[x]]
			x = parent[x]
		}
		return x
	}
	const unite = (a: number, b: number) => {
		const ra = find(a)
		const rb = find(b)
		if (ra !== rb) parent[rb] = ra
	}

	for (let i = 0; i < items.length; i++) {
		for (let j = i + 1; j < items.length; j++) {
			const sharesSubsystem = items[i].subsystems.some(s => items[j].subsystems.includes(s))
			if (sharesSubsystem || tokensShareConcept(items[i].tokens, items[j].tokens)) {
				unite(i, j)
			}
		}
	}

	const grouped = new Map<number, { indices: number[]; subs: Set<string>; toks: Set<string> }>()
	for (let i = 0; i < items.length; i++) {
		const root = find(i)
		const bucket = grouped.get(root) || { indices: [], subs: new Set<string>(), toks: new Set<string>() }
		bucket.indices.push(items[i].index)
		for (const s of items[i].subsystems) bucket.subs.add(s)
		for (const t of items[i].tokens) bucket.toks.add(t)
		grouped.set(root, bucket)
	}

	const clusters: ICriterionCluster[] = Array.from(grouped.values()).map(g => ({
		criteriaIndices: g.indices,
		subsystems: Array.from(g.subs),
		tokens: Array.from(g.toks)
	}))

	const clustersWithExplicitTargets = clusters.filter(c => c.subsystems.length > 0).length
	return { clusters, clustersWithExplicitTargets }
}

function hasMultiClauseTitle(title: string): boolean {
	const cleaned = title.replace(/^[a-z0-9_-]+:\s*/i, '').trim()
	const clauses = cleaned
		.split(/(?:,\s*and\s+|;\s*|\s*,\s*|\s+\band\b\s+)/i)
		.map(c => c.trim())
		.filter(Boolean)

	if (clauses.length < 2) return false

	let verbClauses = 0
	for (const clause of clauses) {
		const firstWord = (clause.match(/^[a-zA-Z-]+/)?.[0] || '').toLowerCase()
		if (TITLE_ACTION_VERBS.has(firstWord)) {
			verbClauses++
		}
	}
	return verbClauses >= 2
}

function hasDisjointScopeList(scope: string): boolean {
	const lines = scope
		.split(/\r?\n/)
		.map(l => l.replace(/^\s*[-*]\s+/, '').trim())
		.filter(Boolean)

	const candidates = lines.length >= 3
		? lines
		: scope
			.split(/(?:,\s*and\s+|;\s*|\s*,\s*)/i)
			.map(s => s.trim())
			.filter(Boolean)

	if (candidates.length < 3) return false

	const items = candidates
		.filter(text => !isBoilerplateOrVerificationCriterion(text))
		.map((text, idx) => ({ index: idx, checked: false, text }))

	if (items.length < 3) return false
	const { clusters } = clusterCriteria(items, false)
	return clusters.length >= 3
}

function hasBundlingFraming(task: IParsedTask): boolean {
	if (hasMultiClauseTitle(task.title)) return true
	const combined = `${task.problem}\n${task.scope}`
	if (/\bumbrella\b/i.test(task.title) || /\bumbrella\s+tracker\b/i.test(combined)) return true
	if (/^\|\s*sub-?task\s*\|/im.test(combined)) return true
	const inlineNumbers = combined.match(/\(\d+\)/g)
	if (inlineNumbers && inlineNumbers.length >= 2) return true
	if (hasDisjointScopeList(task.scope)) return true
	return false
}

function countNonLayerPrimarySubsystems(primarySubsystems: ISubsystemRef[]): number {
	const structural = primarySubsystems.filter(s => !s.key.startsWith('comp:'))
	const compOnly = primarySubsystems.filter(s => s.key.startsWith('comp:'))

	if (structural.length === 0) {
		return compOnly.length
	}

	const nonLayerStructural = structural.filter(s => {
		if (!s.key.startsWith('src:')) return true
		const subdir = s.key.slice(4)
		return !SRC_LAYER_DIRS.has(subdir)
	}).length

	// Only count extra free-form `component` labels when multiple distinct component labels were supplied
	return nonLayerStructural + (compOnly.length >= 2 ? compOnly.length : 0)
}

/**
 * Analyzes a task for size limits, cross-subsystem spread, and bundled multi-concern criteria.
 */
export function analyzeTaskConcerns(task: IParsedTask): IConcernAnalysisResult {
	const reasons: string[] = []
	const textSources = [
		task.title,
		task.problem,
		task.scope,
		...task.acceptanceCriteria.map(c => c.text)
	]

	if (task.acceptanceCriteria.length > MAX_CRITERIA_GATE) {
		reasons.push(`${task.acceptanceCriteria.length} acceptance criteria (max: ${MAX_CRITERIA_GATE})`)
	}

	const referencedFiles = extractReferencedFiles([task.scope, task.problem])
	if (referencedFiles.length > MAX_SCOPE_FILES_GATE) {
		reasons.push(`${referencedFiles.length} referenced files (max: ${MAX_SCOPE_FILES_GATE})`)
	}

	const allSubsystems = extractSubsystemRefs(textSources, task.component)
	const primarySubsystems = allSubsystems.filter(s => s.role === 'primary')
	const distinctPrimaryCount = countNonLayerPrimarySubsystems(primarySubsystems)
	const { clusters, clustersWithExplicitTargets } = clusterCriteria(task.acceptanceCriteria, primarySubsystems.length > 0)

	if (distinctPrimaryCount > MAX_PRIMARY_SUBSYSTEMS_GATE) {
		const labels = primarySubsystems.map(s => s.label).slice(0, 5).join(', ')
		reasons.push(`spans ${distinctPrimaryCount} distinct subsystems (${labels}; max: ${MAX_PRIMARY_SUBSYSTEMS_GATE})`)
	} else if (primarySubsystems.length >= 2 && clusters.length >= 2 && clustersWithExplicitTargets >= 2) {
		reasons.push(`bundles ${clusters.length} disjoint concern clusters across multiple subsystems (${primarySubsystems.map(s => s.label).join(', ')})`)
	} else if (clustersWithExplicitTargets >= 2 && clusters.length >= 2) {
		reasons.push(`bundles ${clusters.length} disjoint concern clusters targeting separate files/subsystems`)
	} else if (
		clusters.length >= 2 &&
		hasBundlingFraming(task) &&
		!(referencedFiles.length === 1 && primarySubsystems.length <= 1) &&
		(clusters.length >= 3 || (primarySubsystems.length === 0 && referencedFiles.length === 0))
	) {
		reasons.push(`bundles ${clusters.length} unrelated concern clusters in one task`)
	}

	return {
		allowed: reasons.length === 0,
		reasons,
		referencedFiles,
		primarySubsystems,
		clusters
	}
}

/**
 * Enforces the one-task-one-concern workflow gate beyond size-only heuristics.
 */
export function enforceOneTaskOneConcernGate(task: IParsedTask): string | null {
	const analysis = analyzeTaskConcerns(task)
	if (analysis.allowed) return null
	return `One-task-one-concern gate blocked ${task.id}: This task ${analysis.reasons.join(' and ')}. Explode it into separate main tasks or \`PREFIX-XXX-YY\` subtasks (via \`parentId\`).`
}
