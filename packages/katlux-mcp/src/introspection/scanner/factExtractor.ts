/**
 * Source code fact extractor for Layer 1 workspace indexing.
 * Extracts imports, re-export edges, exports, annotations, and domain-specific analyzer facts.
 */

import { dirname, join } from 'node:path'
import { analyzeVueComponent } from '../analyzers/componentAnalyzer.js'
import { analyzeProviders } from '../analyzers/providerAnalyzer.js'
import { parseServerRoute } from '../analyzers/routeAnalyzer.js'
import { analyzeOrmAndDatabase } from '../analyzers/ormAnalyzer.js'
import { analyzeTypesAndClasses } from '../analyzers/typeAnalyzer.js'
import { analyzeSqlFile, analyzeEmbeddedQueries, analyzeRouteDataFilters } from '../analyzers/sql.js'
import { extractAnnotations, NON_ISSUE_STANDARD_KEYS } from './packageGates.js'
import type { IFileImport, IFileFacts, TFileKind } from '../types.js'

const ISSUE_KEY_PATTERN = /\b([A-Z][A-Z0-9]{1,9}-\d+(?:-\d+)?)\b(?![-A-Za-z0-9])/g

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

function resolveImportSource(fileDir: string, source: string): string | undefined {
	if (source.startsWith('.')) {
		const joined = join(fileDir, source).replace(/\\/g, '/')
		return joined.startsWith('./') ? joined.slice(2) : joined
	}
	if (source.startsWith('~/') || source.startsWith('@/')) {
		return source.slice(2)
	}
	return undefined
}

function parseNamedSpecifiers(namedBlock: string): Array<{ imported: string; local: string }> {
	const specifiers: Array<{ imported: string; local: string }> = []
	for (const part of namedBlock.split(',')) {
		const trimmedPart = part.trim()
		if (!trimmedPart) continue
		const cleanPart = trimmedPart.replace(/^type\s+/, '')
		if (cleanPart.includes(' as ')) {
			const [imported, local] = cleanPart.split(/\s+as\s+/)
			specifiers.push({ imported: imported.trim(), local: local.trim() })
		} else {
			specifiers.push({ imported: cleanPart, local: cleanPart })
		}
	}
	return specifiers
}

/**
 * Extracts basic facts, imports (including re-exports), and exports from source code
 * without retaining AST or full code in memory.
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
	const exportsSet = new Set<string>()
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
			specifiers.push(...parseNamedSpecifiers(namedImports))
		}

		imports.push({
			source,
			resolvedPath: resolveImportSource(fileDir, source),
			specifiers,
			isTypeOnly: match[0].includes('import type')
		})
	}

	// 1b. Extract barrel re-exports (export ... from '...') as graph edges so facade barrels
	// preserve ProjectGraph links between callers and submodules.
	const reexportRegex = /export\s+(?:type\s+)?(?:(\*\s+as\s+\w+)|(\*)|(?:\{([^}]+)\}))\s+from\s+['"]([^'"]+)['"]/g
	while ((match = reexportRegex.exec(content)) !== null) {
		const starAs = match[1]
		const starAll = match[2]
		const namedExports = match[3]
		const source = match[4]
		const specifiers: Array<{ imported: string; local: string }> = []

		if (starAs) {
			const local = starAs.replace(/\*\s+as\s+/, '').trim()
			specifiers.push({ imported: '*', local })
			exportsSet.add(local)
		} else if (starAll) {
			specifiers.push({ imported: '*', local: '*' })
		} else if (namedExports) {
			const parsed = parseNamedSpecifiers(namedExports)
			specifiers.push(...parsed)
			for (const s of parsed) {
				exportsSet.add(s.local)
			}
		}

		imports.push({
			source,
			resolvedPath: resolveImportSource(fileDir, source),
			specifiers,
			isTypeOnly: /^export\s+type\b/.test(match[0])
		})
	}

	// 2. Extract local exports
	const exportRegex = /export\s+(?:default\s+|type\s+)?(?:(?:class|interface|type|const|function|enum)\s+([a-zA-Z0-9_$]+)|(?:\{([^}]+)\}))/g
	while ((match = exportRegex.exec(content)) !== null) {
		if (match[1]) {
			exportsSet.add(match[1])
		} else if (match[2]) {
			for (const spec of parseNamedSpecifiers(match[2])) {
				exportsSet.add(spec.local)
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

	// 10. Types, interfaces, classes, enums, functions analysis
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
		exports: Array.from(exportsSet),
		facts
	}
}

