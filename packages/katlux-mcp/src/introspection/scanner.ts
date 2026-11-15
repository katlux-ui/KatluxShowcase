/**
 * Workspace scanner & lazy external type declaration extractor for Katlux MCP introspection.
 * Strictly read-only, never walks node_modules, respects .gitignore, excludes secrets and non-source files.
 */

import { resolve, relative, dirname, basename, extname, join } from 'node:path'
import { readdirSync, existsSync, statSync, readFileSync, type Dirent } from 'node:fs'
import { safeReadFile, isDenylistedPath, isDescendantOf } from '../utils/pathConfinement.js'
import { redactCommentMessage } from './redact.js'
import { GitIgnoreMatcher } from './gitignore.js'
import { analyzeVueComponent } from './analyzers/componentAnalyzer.js'
import { analyzeProviders } from './analyzers/providerAnalyzer.js'
import { parseServerRoute } from './analyzers/routeAnalyzer.js'
import { analyzeOrmAndDatabase } from './analyzers/ormAnalyzer.js'
import { analyzeTypesAndClasses } from './analyzers/typeAnalyzer.js'
import { analyzeSqlFile, analyzeEmbeddedQueries, analyzeRouteDataFilters } from './analyzers/sql.js'
import type {
	IFileRecord,
	IFileImport,
	IFileFacts,
	TFileKind,
	IExternalTypeDeclaration,
	IExternalField,
	IExternalMethod,
	ISkippedStats,
	IPackageVersionGate,
	IAnnotationFact
} from './types.js'

/**
 * Always excluded directory names. Never walked or traversed during project scans.
 */
export const EXCLUDED_DIRS = new Set([
	'node_modules',
	'.nuxt',
	'.output',
	'dist',
	'build',
	'.git',
	'coverage',
	'.vercel',
	'.netlify',
	'.cache'
])

const LOCKFILES = new Set(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb'])

const ISSUE_KEY_PATTERN = /\b([A-Z][A-Z0-9]{1,9}-\d+(?:-\d+)?)\b(?![-A-Za-z0-9])/g
const NON_ISSUE_STANDARD_KEYS = new Set([
	'UTF-8', 'UTF-16', 'UTF-32',
	'SHA-1', 'SHA-224', 'SHA-256', 'SHA-384', 'SHA-512',
	'AES-128', 'AES-192', 'AES-256',
	'RSA-2048', 'RSA-4096',
	'PKCS-1', 'PKCS-8', 'PKCS-12',
	'ISO-8601', 'X-509', 'TLS-1', 'HTTP-2',
	'HS-256', 'RS-256', 'ES-256'
])

/**
 * Extracts comment blocks and line comments from source files so issue-key
 * matching never mistakes string literals (e.g. taxId: 'US-887766554') for tasks.
 */
function extractCommentsText(content: string): string {
	const commentPattern = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?:^|[^\S\r\n:])\/\/[^\r\n]*|\/\/-?[^\r\n]*|^\s*--[^\r\n]*/gm
	const matches: string[] = []
	let m: RegExpExecArray | null
	while ((m = commentPattern.exec(content)) !== null) {
		matches.push(m[0])
	}
	return matches.join('\n')
}

function isTestFilePath(normalized: string, base: string): boolean {
	return (
		/\.(?:spec|test)\.(?:ts|js|mjs)$/i.test(base) ||
		normalized.startsWith('tests/') ||
		normalized.includes('/tests/') ||
		normalized.startsWith('__tests__/') ||
		normalized.includes('/__tests__/')
	)
}

/**
 * Categorizes a file path and determines if it is an inspectable project source file.
 */
export function isInspectableSourceFile(relPath: string): { inspectable: boolean; kind?: TFileKind; extGroup?: string } {
	const normalized = relPath.replace(/\\/g, '/')
	const base = basename(normalized)
	const ext = extname(normalized).toLowerCase()

	// 1. Lockfiles and source maps
	if (LOCKFILES.has(base) || base.endsWith('.map')) {
		return { inspectable: false, extGroup: 'other' }
	}

	// 2. Denylisted secrets
	if (isDenylistedPath(normalized)) {
		return { inspectable: false, extGroup: 'other' }
	}

	const isTestPath = isTestFilePath(normalized, base)

	// 3. Project manifests
	if (
		base === 'package.json' ||
		/^nuxt\.config\.(ts|js|mjs)$/.test(base) ||
		/^app\.config\.(ts|js|mjs)$/.test(base)
	) {
		if (isTestPath && ext !== '.json') {
			return { inspectable: true, kind: 'test', extGroup: 'tsJs' }
		}
		return { inspectable: true, kind: 'config', extGroup: 'tsJs' }
	}

	// 4. Task / todo Markdown context (excluding tests and archived specs)
	const isArchivePath = normalized.startsWith('archive/') || normalized.includes('/archive/')
	const isTaskMdDir =
		normalized.startsWith('todo/') ||
		normalized.includes('/todo/') ||
		normalized.startsWith('tasks/') ||
		normalized.includes('/tasks/')
	if (!isTestPath && !isArchivePath && isTaskMdDir && ext === '.md') {
		return { inspectable: true, kind: 'todo', extGroup: 'todoMd' }
	}

	// 5. Code, templates and styles
	if (ext === '.vue') {
		if (isTestPath) {
			return { inspectable: true, kind: 'test', extGroup: 'vue' }
		}
		const isPage = normalized.includes('/pages/') || normalized.startsWith('pages/')
		return {
			inspectable: true,
			kind: isPage ? 'vue-page' : 'vue-component',
			extGroup: 'vue'
		}
	}

	if (ext === '.ts' || ext === '.js' || ext === '.mjs') {
		if (isTestPath) {
			return { inspectable: true, kind: 'test', extGroup: 'tsJs' }
		}
		if (normalized.endsWith('.d.ts')) {
			return { inspectable: true, kind: 'type-declaration', extGroup: 'tsJs' }
		}
		if (
			normalized.includes('/server/api/') ||
			normalized.startsWith('server/api/') ||
			normalized.includes('/server/routes/') ||
			normalized.startsWith('server/routes/')
		) {
			return { inspectable: true, kind: 'server-route', extGroup: 'tsJs' }
		}
		if (
			normalized.includes('/composables/') ||
			normalized.startsWith('composables/') ||
			base.startsWith('use')
		) {
			return { inspectable: true, kind: 'composable', extGroup: 'tsJs' }
		}
		if (base.toLowerCase().includes('provider')) {
			return { inspectable: true, kind: 'provider', extGroup: 'tsJs' }
		}
		return { inspectable: true, kind: 'other', extGroup: 'tsJs' }
	}

	if (ext === '.scss' || ext === '.css') {
		return { inspectable: true, kind: isTestPath ? 'test' : 'other', extGroup: 'scssCss' }
	}

	if (ext === '.sql') {
		return { inspectable: true, kind: isTestPath ? 'test' : 'sql', extGroup: 'sqlPrisma' }
	}

	if (ext === '.prisma') {
		return { inspectable: true, kind: isTestPath ? 'test' : 'prisma', extGroup: 'sqlPrisma' }
	}

	return { inspectable: false, extGroup: 'other' }
}

/**
 * Zero-dependency Semver parser.
 */
export function parseSemver(v: string): { major: number; minor: number; patch: number; prerelease?: string } {
	const cleaned = v.trim().replace(/^[v^~=><\s]+/, '')
	const [core, ...preParts] = cleaned.split('-')
	const prerelease = preParts.length > 0 ? preParts.join('-') : undefined
	const segments = core.split('.').map((s) => {
		const num = parseInt(s, 10)
		return isNaN(num) ? 0 : num
	})
	return {
		major: segments[0] ?? 0,
		minor: segments[1] ?? 0,
		patch: segments[2] ?? 0,
		prerelease
	}
}

/**
 * Compares two semver version strings.
 * Returns > 0 if v1 > v2, < 0 if v1 < v2, 0 if equal.
 */
export function compareSemver(v1: string, v2: string): number {
	const p1 = parseSemver(v1)
	const p2 = parseSemver(v2)

	if (p1.major !== p2.major) return p1.major - p2.major
	if (p1.minor !== p2.minor) return p1.minor - p2.minor
	if (p1.patch !== p2.patch) return p1.patch - p2.patch

	// Versions without prerelease have higher precedence than those with prerelease
	if (!p1.prerelease && p2.prerelease) return 1
	if (p1.prerelease && !p2.prerelease) return -1
	if (p1.prerelease && p2.prerelease) {
		return p1.prerelease.localeCompare(p2.prerelease)
	}

	return 0
}

/**
 * Parses package version gate expressions like:
 * - "pinia >= 2.3.0"
 * - "pinia < 2.3.0"
 * - "@katlux/core ^0.4.0"
 * - "vue-router 4.5.0"
 * - "pinia@2.3.0"
 */
export function parsePackageGate(expr: string): IPackageVersionGate | null {
	const cleaned = expr.trim()
	const gateRegex = /^(@?[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)?)(?:@)?\s*(>=|>|<=|<|==|=|===|\^|~)?\s*(v?[0-9]+(?:\.[0-9]+)*(?:-[a-zA-Z0-9._-]+)?)$/
	const match = cleaned.match(gateRegex)
	if (!match) return null

	const packageName = match[1]
	let rawOp = match[2] || '>='
	if (rawOp === '==' || rawOp === '===') rawOp = '='
	const operator = rawOp as IPackageVersionGate['operator']
	const targetVersion = match[3].replace(/^v/, '')

	return {
		packageName,
		operator,
		targetVersion,
		status: 'blocked'
	}
}

/**
 * Evaluates whether a package version gate is 'blocked', 'ready' (to refactor), or 'uninstalled'.
 * Supports forward target syntax (pkg >= 2.3.0) and affected-version syntax (pkg < 2.3.0).
 */
export function evaluatePackageGate(
	gate: IPackageVersionGate,
	installedVersion?: string
): 'blocked' | 'ready' | 'uninstalled' {
	if (!installedVersion) {
		return 'uninstalled'
	}

	const cmp = compareSemver(installedVersion, gate.targetVersion)

	switch (gate.operator) {
		case '>=':
		case '=':
		case '^':
		case '~':
			return cmp >= 0 ? 'ready' : 'blocked'
		case '>':
			return cmp > 0 ? 'ready' : 'blocked'
		case '<':
			// Affected version syntax: workaround applies while installed < target, ready once installed >= target
			return cmp >= 0 ? 'ready' : 'blocked'
		case '<=':
			// Affected version syntax: workaround applies while installed <= target, ready once installed > target
			return cmp > 0 ? 'ready' : 'blocked'
		default:
			return cmp >= 0 ? 'ready' : 'blocked'
	}
}

/**
 * Resolves installed package version from <root>/node_modules/<pkg>/package.json
 * with fallback to <root>/package.json. Cached in RAM.
 */
export function resolveInstalledPackageVersion(
	root: string,
	packageName: string,
	cache?: Map<string, string>
): string | undefined {
	if (cache && cache.has(packageName)) {
		const cached = cache.get(packageName)
		return cached ? cached : undefined
	}

	let resolvedVersion: string | undefined

	// 1. Check <root>/node_modules/<packageName>/package.json
	try {
		const nmPkgPath = join(root, 'node_modules', packageName, 'package.json')
		if (existsSync(nmPkgPath)) {
			const raw = readFileSync(nmPkgPath, 'utf-8')
			const parsed = JSON.parse(raw)
			if (parsed.version && typeof parsed.version === 'string') {
				resolvedVersion = parsed.version.trim()
			}
		}
	} catch {
		// ignore
	}

	// 2. Fallback to <root>/package.json
	if (!resolvedVersion) {
		try {
			const rootPkgPath = join(root, 'package.json')
			if (existsSync(rootPkgPath)) {
				const raw = readFileSync(rootPkgPath, 'utf-8')
				const parsed = JSON.parse(raw)
				const deps = {
					...(parsed.dependencies || {}),
					...(parsed.devDependencies || {}),
					...(parsed.peerDependencies || {})
				}
				const spec = deps[packageName]
				if (spec && typeof spec === 'string') {
					resolvedVersion = spec.replace(/^[v^~=><\s]+/, '').trim()
				}
			}
		} catch {
			// ignore
		}
	}

	if (cache) {
		cache.set(packageName, resolvedVersion || '')
	}

	return resolvedVersion
}

/**
 * Extracts inline code annotations (@workaround, TODO, FIXME, HACK)
 * and markdown task package gates (- **Wait For Package**: ...).
 */
export function extractAnnotations(
	content: string,
	kind: TFileKind,
	relPath: string,
	root?: string,
	packageCache?: Map<string, string>
): IAnnotationFact[] {
	const annotations: IAnnotationFact[] = []
	const lines = content.split('\n')

	const isTaskFile =
		kind === 'todo' ||
		relPath.startsWith('todo/') ||
		relPath.includes('/todo/') ||
		relPath.startsWith('tasks/') ||
		relPath.includes('/tasks/')

	let fileTaskId: string | undefined
	if (isTaskFile) {
		const taskMatch = relPath.match(/\b([A-Z][A-Z0-9]{1,9}-\d+(?:-\d+)?)\b/)
		if (taskMatch && !NON_ISSUE_STANDARD_KEYS.has(taskMatch[1])) {
			fileTaskId = taskMatch[1]
		}
	}

	const ANNOTATION_REGEX = /(?:^|\s)(?:\/\/|#|<!--|\/\*|\*|(?<=^\s*)-)\s*(@?workaround\b|TODO\b|FIXME\b|HACK\b)(.*)$/i
	const TASK_MD_GATE_REGEX = /-\s*\*\*(?:Wait For Package|Blocked By Package)\*\*:\s*`?([^`\r\n]+)`?/i

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]
		const lineNumber = i + 1

		// 1. Check for markdown task package gates
		if (isTaskFile) {
			const mdMatch = line.match(TASK_MD_GATE_REGEX)
			if (mdMatch) {
				const gateExpr = mdMatch[1].trim()
				const gate = parsePackageGate(gateExpr)
				if (gate) {
					if (root) {
						const installed = resolveInstalledPackageVersion(root, gate.packageName, packageCache)
						gate.installedVersion = installed
						gate.status = evaluatePackageGate(gate, installed)
					}
					annotations.push({
						kind: 'workaround',
						line: lineNumber,
						message: redactCommentMessage(`Wait for package ${gateExpr}`),
						taskId: fileTaskId,
						packageGate: gate
					})
				}
				continue
			}
		}

		// 2. Check for standard code annotations
		const match = line.match(ANNOTATION_REGEX)
		if (!match) continue

		const rawKind = match[1].toLowerCase().replace(/^@/, '')
		const kindValue = (rawKind === 'workaround'
			? 'workaround'
			: rawKind === 'todo'
				? 'todo'
				: rawKind === 'fixme'
					? 'fixme'
					: 'hack') as IAnnotationFact['kind']

		let rest = match[2] || ''

		// Extract (pkg op ver) if present
		let packageGate: IPackageVersionGate | undefined
		const gateParenMatch = rest.match(/\(([^)]+)\)/)
		if (gateParenMatch) {
			const parsed = parsePackageGate(gateParenMatch[1])
			if (parsed) {
				packageGate = parsed
				if (root) {
					const installed = resolveInstalledPackageVersion(root, packageGate.packageName, packageCache)
					packageGate.installedVersion = installed
					packageGate.status = evaluatePackageGate(packageGate, installed)
				}
				rest = rest.replace(gateParenMatch[0], ' ')
			}
		}

		// Extract [KEY-123] or KEY-123 if present
		let taskId: string | undefined
		const taskMatch = rest.match(/\[?\b([A-Z][A-Z0-9]{1,9}-\d+(?:-\d+)?)\b\]?/)
		if (taskMatch && !NON_ISSUE_STANDARD_KEYS.has(taskMatch[1])) {
			taskId = taskMatch[1]
			rest = rest.replace(taskMatch[0], ' ')
		} else if (fileTaskId && isTaskFile) {
			taskId = fileTaskId
		}

		// Clean up message
		rest = rest.replace(/^[:\-\s]+/, '')
		rest = rest.replace(/(?:-->|\*\/|\*|\s)+$/, '')

		let message = rest.trim()
		if (!message) {
			message = packageGate ? `${packageGate.packageName} ${packageGate.operator} ${packageGate.targetVersion}` : kindValue
		}

		message = redactCommentMessage(message)

		annotations.push({
			kind: kindValue,
			line: lineNumber,
			message,
			taskId,
			packageGate
		})
	}

	return annotations
}

/**
 * Extracts basic facts, imports, and exports from source code without retaining AST or full code in memory.
 */
export function extractBasicFileFacts(
	relPath: string,
	content: string,
	kind: TFileKind,
	root?: string,
	packageCache?: Map<string, string>
): {
	imports: IFileImport[]
	exports: string[]
	facts: IFileFacts
} {
	const imports: IFileImport[] = []
	const exportsList: string[] = []
	const fileDir = dirname(relPath)

	// 1. Extract imports: import { A, B as C } from './utils'
	const importRegex = /import\s+(?:type\s+)?(?:(\*\s+as\s+\w+)|(?:\{([^}]+)\})|(\w+))?\s*(?:from\s+)?['"]([^'"]+)['"]/g
	let match: RegExpExecArray | null
	while ((match = importRegex.exec(content)) !== null) {
		const starImport = match[1]
		const namedImports = match[2]
		const defaultImport = match[3]
		const source = match[4]
		const specifiers: Array<{ imported: string; local: string }> = []

		if (starImport) {
			const local = starImport.replace(/\*\s+as\s+/, '').trim()
			specifiers.push({ imported: '*', local })
		}
		if (defaultImport) {
			specifiers.push({ imported: 'default', local: defaultImport.trim() })
		}
		if (namedImports) {
			for (const part of namedImports.split(',')) {
				const trimmedPart = part.trim()
				if (!trimmedPart) continue
				if (trimmedPart.includes(' as ')) {
					const [imported, local] = trimmedPart.split(/\s+as\s+/)
					specifiers.push({ imported: imported.trim(), local: local.trim() })
				} else {
					specifiers.push({ imported: trimmedPart, local: trimmedPart })
				}
			}
		}

		// Resolve relative local imports and project aliases (~/ or @/)
		let resolvedPath: string | undefined
		if (source.startsWith('.')) {
			const joined = join(fileDir, source).replace(/\\/g, '/')
			resolvedPath = joined.startsWith('./') ? joined.slice(2) : joined
		} else if (source.startsWith('~/') || source.startsWith('@/')) {
			resolvedPath = source.slice(2)
		}

		imports.push({
			source,
			resolvedPath,
			specifiers,
			isTypeOnly: match[0].includes('import type')
		})
	}

	// 2. Extract exports
	const exportRegex = /export\s+(?:default\s+)?(?:(?:class|interface|type|const|function|enum)\s+([a-zA-Z0-9_$]+)|(?:\{([^}]+)\}))/g
	while ((match = exportRegex.exec(content)) !== null) {
		if (match[1]) {
			exportsList.push(match[1])
		} else if (match[2]) {
			for (const part of match[2].split(',')) {
				const item = part.trim()
				if (!item) continue
				const name = item.includes(' as ') ? item.split(/\s+as\s+/)[1].trim() : item
				exportsList.push(name)
			}
		}
	}

	// 3. Extract issue / task references (e.g. TASK-057, ENG-123, PROJ-45)
	// For code files, scan only comments so string literals (like tax IDs) are excluded.
	const todoSearchText = kind === 'todo' ? content : extractCommentsText(content)
	const todoSet = new Set<string>()
	const todoRegex = new RegExp(ISSUE_KEY_PATTERN.source, 'g')
	while ((match = todoRegex.exec(todoSearchText)) !== null) {
		if (!NON_ISSUE_STANDARD_KEYS.has(match[1])) {
			todoSet.add(match[1])
		}
	}

	// Extract annotations and package version gates
	const annotations = extractAnnotations(content, kind, relPath, root, packageCache)
	for (const ann of annotations) {
		if (ann.taskId) {
			todoSet.add(ann.taskId)
		}
	}

	// For task/todo Markdown files, extract referenced code/file paths into facts.referencedFiles
	let referencedFiles: string[] | undefined
	if (kind === 'todo') {
		const fileRefSet = new Set<string>()
		const fileRefRegex = /(?:[a-zA-Z0-9_\-./]+\.(?:vue|ts|js|mjs|scss|css))/g
		let frm: RegExpExecArray | null
		while ((frm = fileRefRegex.exec(content)) !== null) {
			const cleanedRef = frm[0].replace(/^\.\//, '')
			if (cleanedRef) {
				fileRefSet.add(cleanedRef)
			}
		}
		if (fileRefSet.size > 0) {
			referencedFiles = Array.from(fileRefSet)
		}
	}

	let katluxComponents: string[] | undefined
	let customComponents: string[] | undefined
	let componentUsages: any[] | undefined
	let providers: any[] | undefined
	let routes: any[] | undefined
	let styles: any | undefined
	let styleBlocks: any[] | undefined
	let declaredProps: string[] | undefined
	let declaredEmits: string[] | undefined
	let declaredSlots: string[] | undefined

	// 4. Vue SFC Analysis (Template, Styles, Components, Props, Slots, Events)
	if (kind === 'vue-page' || kind === 'vue-component') {
		const vueAnalysis = analyzeVueComponent(relPath, content)
		if (vueAnalysis.katluxComponents.length > 0) katluxComponents = vueAnalysis.katluxComponents
		if (vueAnalysis.customComponents.length > 0) customComponents = vueAnalysis.customComponents
		if (vueAnalysis.componentUsages.length > 0) componentUsages = vueAnalysis.componentUsages
		if (vueAnalysis.styleBlocks.length > 0) styleBlocks = vueAnalysis.styleBlocks
		if (vueAnalysis.declaredProps && vueAnalysis.declaredProps.length > 0) declaredProps = vueAnalysis.declaredProps
		if (vueAnalysis.declaredEmits && vueAnalysis.declaredEmits.length > 0) declaredEmits = vueAnalysis.declaredEmits
		if (vueAnalysis.declaredSlots && vueAnalysis.declaredSlots.length > 0) declaredSlots = vueAnalysis.declaredSlots
		styles = vueAnalysis.styles

		// Also check script block in Vue for DataProviders
		const provAnalysis = analyzeProviders(relPath, content)
		if (provAnalysis.providers.length > 0) {
			providers = provAnalysis.providers
		}
	} else if (kind === 'server-route') {
		// 5. Server Route Analysis
		const parsedRoute = parseServerRoute(relPath)
		if (parsedRoute) {
			const totalLines = content.split('\n').length
			parsedRoute.lineStart = 1
			parsedRoute.lineEnd = totalLines
			const dataFilterRes = analyzeRouteDataFilters(relPath, content)
			if (dataFilterRes.usesDataFilter) {
				parsedRoute.usesDataFilter = true
				parsedRoute.filterImports = dataFilterRes.filterImports
			}
			routes = [parsedRoute]
		}
	} else if (kind !== 'test' && kind !== 'todo') {
		// 6. TS/JS composables, providers, modules (skip test fixtures and markdown docs)
		const provAnalysis = analyzeProviders(relPath, content)
		if (provAnalysis.providers.length > 0) {
			providers = provAnalysis.providers
		}

		// Extract CSS tokens or classes if CSS/SCSS
		const tokensSet = new Set<string>()
		const tokenRegex = /--k-[a-zA-Z0-9-_]+/g
		while ((match = tokenRegex.exec(content)) !== null) {
			tokensSet.add(match[0])
		}
		if (tokensSet.size > 0) {
			styles = { tokens: Array.from(tokensSet) }
		}
	}

	let database: {
		tables?: string[]
		models?: string[]
		collections?: string[]
		schemas?: any[]
		alterations?: any[]
		queries?: any[]
		seedInserts?: Record<string, number>
	} | undefined
	let typesList: any[] | undefined

	// 7. SQL DDL (.sql files)
	if (kind === 'sql') {
		const sqlRes = analyzeSqlFile(relPath, content)
		const tables = sqlRes.tables.filter(t => t.kind === 'table').map(t => t.name)
		const views = sqlRes.tables.filter(t => t.kind === 'view').map(t => t.name)
		database = {
			tables: [...tables, ...views],
			schemas: sqlRes.tables,
			alterations: sqlRes.alterations.length > 0 ? sqlRes.alterations : undefined,
			seedInserts: Object.keys(sqlRes.seedInserts).length > 0 ? sqlRes.seedInserts : undefined
		}
	}

	// 8. ORM & Database schema analysis (Prisma, Drizzle, Kysely, TypeORM, Mongoose)
	if (
		kind === 'prisma' ||
		kind === 'sql' ||
		kind === 'server-route' ||
		kind === 'composable' ||
		kind === 'provider' ||
		kind === 'other'
	) {
		const ormRes = analyzeOrmAndDatabase(relPath, content)
		if (ormRes.tables.length > 0) {
			const tables = ormRes.tables.filter(t => t.kind === 'table').map(t => t.name)
			const collections = ormRes.tables.filter(t => t.kind === 'collection').map(t => t.name)
			if (!database) database = {}
			database.tables = Array.from(new Set([...(database.tables || []), ...tables]))
			database.collections = Array.from(new Set([...(database.collections || []), ...collections]))
			database.schemas = [...(database.schemas || []), ...ormRes.tables]
		}
	}

	// 9. Embedded SQL & NoSQL queries in server routes, composables, repositories, services
	if (
		kind === 'server-route' ||
		kind === 'composable' ||
		kind === 'provider' ||
		kind === 'other'
	) {
		const queryRes = analyzeEmbeddedQueries(relPath, content)
		if (queryRes.queries.length > 0) {
			if (!database) database = {}
			database.queries = queryRes.queries
		}
	}

	// 8. Types, interfaces, classes, enums, functions analysis
	if (
		kind === 'type-declaration' ||
		kind === 'server-route' ||
		kind === 'composable' ||
		kind === 'provider' ||
		kind === 'vue-component' ||
		kind === 'vue-page' ||
		kind === 'other'
	) {
		const typeRes = analyzeTypesAndClasses(relPath, content)
		if (typeRes.types.length > 0) {
			typesList = typeRes.types
		}
	}

	const facts: IFileFacts = {
		kind,
		components: customComponents,
		componentUsages,
		katluxComponents,
		declaredProps,
		declaredEmits,
		declaredSlots,
		providers,
		routes,
		styles,
		styleBlocks,
		database,
		types: typesList,
		todoTasks: todoSet.size > 0 ? Array.from(todoSet) : undefined,
		referencedFiles,
		annotations: annotations.length > 0 ? annotations : undefined
	}

	return {
		imports,
		exports: exportsList,
		facts
	}
}

export const DEFAULT_WALK_MAX_FILES = 20_000
export const DEFAULT_WALK_TIMEOUT_MS = 30_000

export interface IWalkOptions {
	yieldEvery?: number
	maxFiles?: number
	timeoutMs?: number
}

export interface IWalkResult {
	totalWalked: number
	skipped: ISkippedStats
	truncated: boolean
	truncationReason?: 'maxFiles' | 'timeout'
}

/**
 * Asynchronously walks the project workspace, respecting .gitignore,
 * skipping excluded directories (node_modules, .nuxt, etc.), secrets, and non-source files.
 * Yields every 50 files so stdio and event loop are never blocked, and enforces
 * configurable maxFiles (default 20,000) and timeoutMs (default 30,000ms) bounds.
 */
export async function walkProjectWorkspace(
	root: string,
	onFile: (relPath: string, stat: { mtimeMs: number; size: number }) => Promise<void> | void,
	options: IWalkOptions = {}
): Promise<IWalkResult> {
	const yieldEvery = options.yieldEvery ?? 50
	const maxFiles = options.maxFiles ?? DEFAULT_WALK_MAX_FILES
	const timeoutMs = options.timeoutMs ?? DEFAULT_WALK_TIMEOUT_MS
	const startTime = Date.now()
	const gitignoreMatcher = new GitIgnoreMatcher()

	// Read root .gitignore if present
	const rootGitIgnorePath = resolve(root, '.gitignore')
	if (existsSync(rootGitIgnorePath)) {
		try {
			const content = readFileSync(rootGitIgnorePath, 'utf-8')
			gitignoreMatcher.addGitIgnore(content, '')
		} catch {
			// ignore
		}
	}

	const skipped: ISkippedStats = {
		gitignore: 0,
		denylist: 0,
		binary: 0,
		oversized: 0,
		extensions: {
			vue: 0,
			tsJs: 0,
			scssCss: 0,
			sqlPrisma: 0,
			todoMd: 0,
			other: 0
		}
	}

	let fileCounter = 0
	let truncated = false
	let truncationReason: 'maxFiles' | 'timeout' | undefined

	function checkBounds(): boolean {
		if (truncated) return true
		if (fileCounter >= maxFiles) {
			truncated = true
			truncationReason = 'maxFiles'
			return true
		}
		if (Date.now() - startTime >= timeoutMs) {
			truncated = true
			truncationReason = 'timeout'
			return true
		}
		return false
	}

	async function walkDir(currentDir: string, relDir: string): Promise<void> {
		if (checkBounds()) return

		let entries: Dirent<string>[] = []
		try {
			entries = readdirSync(currentDir, { withFileTypes: true, encoding: 'utf-8' })
		} catch {
			return
		}

		// Check for nested .gitignore
		const localGitIgnore = entries.find((e) => e.isFile() && String(e.name) === '.gitignore')
		if (localGitIgnore && relDir) {
			try {
				const nestedPath = resolve(currentDir, '.gitignore')
				const nestedContent = readFileSync(nestedPath, 'utf-8')
				gitignoreMatcher.addGitIgnore(nestedContent, relDir)
			} catch {
				// ignore
			}
		}

		for (const entry of entries) {
			if (checkBounds()) return

			const entryName = String(entry.name)
			const entryRelPath = relDir ? `${relDir}/${entryName}` : entryName
			const fullPath = resolve(currentDir, entryName)

			if (entry.isDirectory()) {
				// Excluded directories are NEVER walked
				if (EXCLUDED_DIRS.has(entryName)) {
					continue
				}
				// Check gitignore for directory
				if (gitignoreMatcher.isIgnored(entryRelPath, true)) {
					skipped.gitignore++
					continue
				}
				// Recurse into subdirectories
				await walkDir(fullPath, entryRelPath)
				if (truncated) return
			} else if (entry.isFile()) {
				// 1. Secret denylist check BEFORE any read
				if (isDenylistedPath(entryRelPath)) {
					skipped.denylist++
					continue
				}

				// 2. Gitignore check
				if (gitignoreMatcher.isIgnored(entryRelPath, false)) {
					skipped.gitignore++
					continue
				}

				// 3. Inspectable source check
				const check = isInspectableSourceFile(entryRelPath)
				if (!check.inspectable) {
					if (check.extGroup === 'vue') skipped.extensions.vue++
					else if (check.extGroup === 'tsJs') skipped.extensions.tsJs++
					else if (check.extGroup === 'scssCss') skipped.extensions.scssCss++
					else if (check.extGroup === 'sqlPrisma') skipped.extensions.sqlPrisma++
					else if (check.extGroup === 'todoMd') skipped.extensions.todoMd++
					else skipped.extensions.other++
					continue
				}

				// 4. File stat check
				let stat: { mtimeMs: number; size: number }
				try {
					stat = statSync(fullPath)
				} catch {
					continue
				}

				if (checkBounds()) return
				if (fileCounter > 0 && fileCounter % yieldEvery === 0) {
					await new Promise((res) => setImmediate(res))
					if (checkBounds()) return
				}

				fileCounter++
				await onFile(entryRelPath, stat)
			}
		}
	}

	await walkDir(root, '')
	return { totalWalked: fileCounter, skipped, truncated, truncationReason }
}

/**
 * Lazily resolves external TypeScript declaration files (.d.ts) for a specific symbol.
 * Never walks node_modules; directly targets package.json types field (or .prisma/client/index.d.ts).
 */
export function resolveExternalTypeDeclaration(
	root: string,
	packageName: string,
	symbolName: string
): IExternalTypeDeclaration | null {
	let pkgDir: string | null = null

	// Handle @prisma/client special case
	if (packageName === '@prisma/client') {
		const prismaCandidate = resolve(root, 'node_modules/.prisma/client/index.d.ts')
		if (existsSync(prismaCandidate)) {
			const content = safeReadFile(root, relative(root, prismaCandidate), { maxSize: 1024 * 1024 })
			if (content) {
				return parseTypeDeclarationFromDts(packageName, symbolName, relative(root, prismaCandidate), content)
			}
		}
	}

	// 1. Locate package folder in node_modules
	let checkDir = root
	while (true) {
		const candidate = resolve(checkDir, 'node_modules', packageName)
		if (existsSync(candidate)) {
			pkgDir = candidate
			break
		}
		const parent = dirname(checkDir)
		if (parent === checkDir || !isDescendantOf(root, parent)) {
			break
		}
		checkDir = parent
	}

	if (!pkgDir) {
		return null
	}

	const pkgJsonPath = resolve(pkgDir, 'package.json')
	if (!existsSync(pkgJsonPath)) {
		return null
	}

	let typesPath: string | null = null
	try {
		const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
		const typesField = pkg.types || pkg.typings || pkg.exports?.['.']?.types
		if (typesField) {
			typesPath = resolve(pkgDir, typesField)
		} else {
			const indexDts = resolve(pkgDir, 'index.d.ts')
			if (existsSync(indexDts)) {
				typesPath = indexDts
			}
		}
	} catch {
		return null
	}

	if (!typesPath || !existsSync(typesPath)) {
		return null
	}

	const relDts = relative(root, typesPath)
	let content: string | null = null
	try {
		// Read via safeReadFile with 1 MB limit
		content = safeReadFile(root, relDts, { maxSize: 1024 * 1024 })
	} catch {
		return null
	}

	if (!content) {
		return null
	}

	return parseTypeDeclarationFromDts(packageName, symbolName, relDts, content)
}

/**
 * Escapes special regular expression metacharacters in a literal string.
 */
export function escapeRegExp(str: string): string {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Parses an external .d.ts content to extract declaration metadata for symbolName,
 * including JSDoc @deprecated tags on the symbol or individual fields/methods.
 */
export function parseTypeDeclarationFromDts(
	packageName: string,
	symbolName: string,
	filePath: string,
	dtsContent: string
): IExternalTypeDeclaration | null {
	const escapedSymbol = escapeRegExp(symbolName)
	// Pattern to match interface, type, class, or enum
	const symbolPattern = new RegExp(
		`((?:\\/\\*\\*[\\s\\S]*?\\*\\/\\s*)?)(?:export\\s+)?(interface|type|class|enum)\\s+${escapedSymbol}(?![a-zA-Z0-9_$])([^{;]*)(?:\\{([\\s\\S]*?)\\})?`,
		'm'
	)
	const match = symbolPattern.exec(dtsContent)
	if (!match) {
		return null
	}

	const jsdoc = match[1] || ''
	const kind = match[2] as 'interface' | 'type' | 'class' | 'enum'
	const body = match[4] || ''

	// Check @deprecated tag on symbol
	let symbolDeprecated: string | boolean | undefined
	const deprecationMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
	if (deprecationMatch) {
		symbolDeprecated = deprecationMatch[1]?.trim() || true
	}

	const fields: IExternalField[] = []
	const methods: IExternalMethod[] = []

	if (body) {
		// Parse members: (JSDoc?)(name)(?:)(type)
		const memberRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?([a-zA-Z0-9_$]+)(\??)\s*(?::\s*([^;,\n]+)|\(([^)]*)\)\s*:\s*([^;,\n]+))/g
		let m: RegExpExecArray | null
		while ((m = memberRegex.exec(body)) !== null) {
			const memberJsDoc = m[1] || ''
			const name = m[2]
			const optional = m[3] === '?'
			const fieldType = m[4]?.trim()
			const methodArgs = m[5]
			const methodReturn = m[6]?.trim()

			let memberDeprecated: string | boolean | undefined
			const mDepMatch = memberJsDoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
			if (mDepMatch) {
				memberDeprecated = mDepMatch[1]?.trim() || true
			}

			if (fieldType) {
				fields.push({
					name,
					type: fieldType,
					deprecated: memberDeprecated,
					optional
				})
			} else if (methodReturn) {
				methods.push({
					name,
					signature: `(${methodArgs || ''}) => ${methodReturn}`,
					deprecated: memberDeprecated
				})
			}
		}
	}

	return {
		packageName,
		symbolName,
		filePath,
		kind,
		deprecated: symbolDeprecated,
		fields,
		methods: methods.length > 0 ? methods : undefined,
		rawSnippet: match[0].slice(0, 500)
	}
}
