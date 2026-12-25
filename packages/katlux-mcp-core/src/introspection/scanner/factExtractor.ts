/**
 * Source code fact extractor for Layer 1 workspace indexing (Katlux-agnostic).
 * Extracts imports, re-export edges, exports, annotations, generic Vue SFC facts,
 * server routes, SQL/ORM schemas, and TypeScript types, then invokes registered plugin enrichers.
 */

import { basename, dirname } from 'node:path'
import { analyzeVueComponent } from '../analyzers/componentAnalyzer.js'
import { analyzeStyleContent } from '../analyzers/styleAnalyzer.js'
import { analyzeServerRoutes, extractClientHttpCalls } from '../analyzers/routeAnalyzer.js'
import { analyzeOrmAndDatabase } from '../analyzers/ormAnalyzer.js'
import { analyzeSqlFile, analyzeEmbeddedQueries } from '../analyzers/sql.js'
import { analyzeTypesAndClasses } from '../analyzers/typeAnalyzer.js'
import { analyzeTestFile } from '../analyzers/testAnalyzer.js'
import { analyzeLocaleFile, extractI18nCalls } from '../analyzers/i18nAnalyzer.js'
import { analyzeVueCompositionCalls } from '../analyzers/vueCompositionAnalyzer.js'
import { analyzeCallSites } from '../analyzers/callSiteAnalyzer.js'
import { extractAnnotations, NON_ISSUE_STANDARD_KEYS } from './packageGates.js'
import { parsePackageManifest } from './packageManifest.js'
import {
	getWorkspaceImportResolver,
	resolveImportSourceWithoutRoot,
	type IWorkspaceImportResolver
} from './importResolver.js'
import type { ICallSiteFact, IComponentUsageFact, IFileImport, IFileFacts, IHttpCallFact, ILocaleKeyFact, II18nCallFact, IProvideInjectFact, IRouteFact, IStyleFact, ITypeFact, IWorkspaceEnricher, TFileKind } from '@katlux/mcp-core/types'

const ISSUE_KEY_PATTERN = /(?<![-A-Za-z0-9[])((?=[A-Z0-9]{2,10}-)[A-Z][A-Z0-9]*[A-Z][A-Z0-9]*-\d+(?:-\d+)?)\b(?![-A-Za-z0-9])/g

function extractCommentsText(content: string): string {
	const commentPattern = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?:^|[^\S\r\n:])\/\/-?[^\r\n]*|^\s*--[^\r\n]*/gm
	const matches: string[] = []
	let m: RegExpExecArray | null
	while ((m = commentPattern.exec(content)) !== null) {
		matches.push(m[0])
	}
	return matches.join('\n')
}

export function resolveImportSource(
	fileDir: string,
	source: string,
	root?: string,
	resolver?: IWorkspaceImportResolver
): string | undefined {
	if (resolver) {
		return resolver.resolve(fileDir, source)
	}
	if (root) {
		return getWorkspaceImportResolver(root).resolve(fileDir, source)
	}
	return resolveImportSourceWithoutRoot(fileDir, source)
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

export const DEFAULT_MAX_ANALYZABLE_LINE_LENGTH = 32_768

export interface IExtractFileFactsOptions {
	deadlineMs?: number
	maxLineLength?: number
	importResolver?: IWorkspaceImportResolver
}

function hasOversizedLine(content: string, maxLineLength: number): boolean {
	if (content.length <= maxLineLength) return false
	let lineStart = 0
	while (lineStart < content.length) {
		const nl = content.indexOf('\n', lineStart)
		const lineEnd = nl === -1 ? content.length : nl
		if (lineEnd - lineStart > maxLineLength) {
			return true
		}
		if (nl === -1) break
		lineStart = nl + 1
	}
	return false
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
	packageCache?: Map<string, string>,
	enrichers: IWorkspaceEnricher[] = [],
	options?: IExtractFileFactsOptions
): {
	imports: IFileImport[]
	exports: string[]
	facts: IFileFacts
} {
	const imports: IFileImport[] = []
	const exportsSet = new Set<string>()
	const fileDir = dirname(relPath)
	const deadlineMs = options?.deadlineMs
	const maxLineLength = options?.maxLineLength ?? DEFAULT_MAX_ANALYZABLE_LINE_LENGTH
	const importResolver = options?.importResolver ?? (root ? getWorkspaceImportResolver(root) : undefined)
	const isTimedOut = (): boolean => deadlineMs !== undefined && Date.now() >= deadlineMs

	if (isTimedOut()) {
		return { imports, exports: [], facts: { kind } }
	}

	const isPackageJson = kind === 'config' && basename(relPath) === 'package.json'
	const isNonScriptConfigOrDoc =
		kind === 'doc' ||
		(kind === 'config' && !isPackageJson && !/\.(?:ts|js|mjs|cjs)$/i.test(relPath))

	// Guard against huge minified or hostile single-line files locking up multi-pass regex analyzers.
	// Locale JSON and package.json manifests are handled by bounded iterative / safeJsonParse parsers.
	if (kind !== 'locale' && !isPackageJson && !isNonScriptConfigOrDoc && hasOversizedLine(content, maxLineLength)) {
		return { imports, exports: [], facts: { kind } }
	}

	if (isNonScriptConfigOrDoc) {
		const facts: IFileFacts = { kind }
		for (const enricher of enrichers) {
			if (isTimedOut()) break
			enricher.enrichFileFacts?.(relPath, content, facts, { root: root || '', packageCache })
		}
		return {
			imports,
			exports: [],
			facts
		}
	}

	if (isPackageJson) {
		const packageManifest = parsePackageManifest(content)
		const facts: IFileFacts = {
			kind,
			...(packageManifest ? { packageManifest } : {})
		}
		for (const enricher of enrichers) {
			if (isTimedOut()) break
			enricher.enrichFileFacts?.(relPath, content, facts, { root: root || '', packageCache })
		}
		return {
			imports,
			exports: [],
			facts
		}
	}

	const importRegex = /import\s+(?:type\s+)?(?:(\*\s+as\s+\w+)|(?:\{([^}]+)\})|(\w+))?\s*(?:from\s+)?['"]([^'"]+)['"]/g
	let match: RegExpExecArray | null
	let loopCount = 0
	while ((match = importRegex.exec(content)) !== null) {
		if ((++loopCount & 127) === 0 && isTimedOut()) break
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
			resolvedPath: resolveImportSource(fileDir, source, root, importResolver),
			specifiers,
			isTypeOnly: match[0].includes('import type')
		})
	}

	const reexportRegex = /export\s+(?:type\s+)?(?:(\*\s+as\s+\w+)|(\*)|(?:\{([^}]+)\}))\s+from\s+['"]([^'"]+)['"]/g
	loopCount = 0
	while (!isTimedOut() && (match = reexportRegex.exec(content)) !== null) {
		if ((++loopCount & 127) === 0 && isTimedOut()) break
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
			resolvedPath: resolveImportSource(fileDir, source, root, importResolver),
			specifiers,
			isTypeOnly: /^export\s+type\b/.test(match[0])
		})
	}

	const exportRegex = /export\s+(?:default\s+|type\s+)?(?:(?:class|interface|type|const|function|enum)\s+([a-zA-Z0-9_$]+)|(?:\{([^}]+)\}))/g
	loopCount = 0
	while (!isTimedOut() && (match = exportRegex.exec(content)) !== null) {
		if ((++loopCount & 127) === 0 && isTimedOut()) break
		if (match[1]) {
			exportsSet.add(match[1])
		} else if (match[2]) {
			for (const spec of parseNamedSpecifiers(match[2])) {
				exportsSet.add(spec.local)
			}
		}
	}

	const todoSet = new Set<string>()
	if (!isTimedOut()) {
		const todoSearchText = kind === 'todo' ? content : extractCommentsText(content)
		const todoRegex = new RegExp(ISSUE_KEY_PATTERN.source, 'g')
		loopCount = 0
		while ((match = todoRegex.exec(todoSearchText)) !== null) {
			if ((++loopCount & 127) === 0 && isTimedOut()) break
			if (!NON_ISSUE_STANDARD_KEYS.has(match[1])) {
				todoSet.add(match[1])
			}
		}
	}

	const annotations = isTimedOut() ? [] : extractAnnotations(content, kind, relPath, root, packageCache, deadlineMs)
	for (const ann of annotations) {
		if (ann.taskId) {
			todoSet.add(ann.taskId)
		}
	}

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

	let customComponents: string[] | undefined
	let componentUsages: IComponentUsageFact[] | undefined
	let routes: IRouteFact[] | undefined
	let styles: IStyleFact | undefined
	let styleBlocks: IStyleFact[] | undefined
	let declaredProps: string[] | undefined
	let declaredEmits: string[] | undefined
	let declaredSlots: string[] | undefined
	let templateRange: [number, number] | undefined
	let scriptRange: [number, number] | undefined
	let scriptIsSetup: boolean | undefined
	let styleRanges: Array<[number, number]> | undefined

	if (!isTimedOut() && (kind === 'vue-page' || kind === 'vue-component')) {
		const vueAnalysis = analyzeVueComponent(relPath, content, { deadlineMs })
		if (vueAnalysis.customComponents.length > 0) customComponents = vueAnalysis.customComponents
		if (vueAnalysis.componentUsages.length > 0) componentUsages = vueAnalysis.componentUsages
		if (vueAnalysis.styleBlocks.length > 0) styleBlocks = vueAnalysis.styleBlocks
		if (vueAnalysis.declaredProps && vueAnalysis.declaredProps.length > 0) declaredProps = vueAnalysis.declaredProps
		if (vueAnalysis.declaredEmits && vueAnalysis.declaredEmits.length > 0) declaredEmits = vueAnalysis.declaredEmits
		if (vueAnalysis.declaredSlots && vueAnalysis.declaredSlots.length > 0) declaredSlots = vueAnalysis.declaredSlots
		templateRange = vueAnalysis.templateRange
		scriptRange = vueAnalysis.scriptRange
		scriptIsSetup = vueAnalysis.scriptIsSetup
		styleRanges = vueAnalysis.styleRanges
		styles = vueAnalysis.styles
	} else if (kind === 'server-route') {
		const analyzedRoutes = analyzeServerRoutes(relPath, content, { deadlineMs })
		if (analyzedRoutes.length > 0) {
			routes = analyzedRoutes
		}
	} else if (
		(kind === 'other' || kind === 'composable' || kind === 'provider') &&
		/\.(?:ts|js|mjs)$/i.test(relPath)
	) {
		const analyzedRoutes = analyzeServerRoutes(relPath, content, { deadlineMs })
		if (analyzedRoutes.length > 0) {
			routes = analyzedRoutes
		}
	} else if (kind !== 'test' && kind !== 'todo' && (relPath.endsWith('.css') || relPath.endsWith('.scss'))) {
		const isScss = relPath.endsWith('.scss')
		const analyzed = analyzeStyleContent(content, {
			startLineOffset: 1,
			lang: isScss ? 'scss' : 'css',
			isScss,
			deadlineMs
		})
		if (
			(analyzed.classes && analyzed.classes.length > 0) ||
			(analyzed.tokens && analyzed.tokens.length > 0) ||
			(analyzed.definedScssVars && analyzed.definedScssVars.length > 0) ||
			(analyzed.usedScssVars && analyzed.usedScssVars.length > 0) ||
			(analyzed.definedMixins && analyzed.definedMixins.length > 0) ||
			(analyzed.usedMixins && analyzed.usedMixins.length > 0) ||
			(analyzed.importedFiles && analyzed.importedFiles.length > 0)
		) {
			styles = analyzed
		}
	}

	let database: IFileFacts['database']
	let typesList: ITypeFact[] | undefined

	if (!isTimedOut() && kind === 'sql') {
		const sqlRes = analyzeSqlFile(relPath, content, { deadlineMs })
		const tables = sqlRes.tables.filter(t => t.kind === 'table').map(t => t.name)
		const views = sqlRes.tables.filter(t => t.kind === 'view').map(t => t.name)
		database = {
			tables: [...tables, ...views],
			schemas: sqlRes.tables,
			alterations: sqlRes.alterations.length > 0 ? sqlRes.alterations : undefined,
			seedInserts: Object.keys(sqlRes.seedInserts).length > 0 ? sqlRes.seedInserts : undefined,
			indexes: sqlRes.indexes.length > 0 ? sqlRes.indexes : undefined,
			enums: sqlRes.enums.length > 0 ? sqlRes.enums : undefined,
			triggers: sqlRes.triggers.length > 0 ? sqlRes.triggers : undefined,
			policies: sqlRes.policies.length > 0 ? sqlRes.policies : undefined,
			migration: sqlRes.migration
		}
	}

	if (
		!isTimedOut() &&
		(kind === 'prisma' ||
			kind === 'server-route' ||
			kind === 'composable' ||
			kind === 'provider' ||
			kind === 'other')
	) {
		const ormRes = analyzeOrmAndDatabase(relPath, content, { deadlineMs })
		if (
			ormRes.tables.length > 0 ||
			ormRes.alterations.length > 0 ||
			ormRes.indexes.length > 0 ||
			ormRes.enums.length > 0 ||
			ormRes.triggers.length > 0 ||
			ormRes.policies.length > 0 ||
			ormRes.migration
		) {
			const tables = ormRes.tables.filter(t => t.kind === 'table').map(t => t.name)
			const collections = ormRes.tables.filter(t => t.kind === 'collection').map(t => t.name)
			if (!database) database = {}
			if (tables.length > 0) database.tables = Array.from(new Set([...(database.tables || []), ...tables]))
			if (collections.length > 0) database.collections = Array.from(new Set([...(database.collections || []), ...collections]))
			if (ormRes.tables.length > 0) database.schemas = [...(database.schemas || []), ...ormRes.tables]
			if (ormRes.alterations.length > 0) database.alterations = [...(database.alterations || []), ...ormRes.alterations]
			if (ormRes.indexes.length > 0) database.indexes = [...(database.indexes || []), ...ormRes.indexes]
			if (ormRes.enums.length > 0) database.enums = [...(database.enums || []), ...ormRes.enums]
			if (ormRes.triggers.length > 0) database.triggers = [...(database.triggers || []), ...ormRes.triggers]
			if (ormRes.policies.length > 0) database.policies = [...(database.policies || []), ...ormRes.policies]
			if (ormRes.migration) database.migration = ormRes.migration
		}
	}

	if (
		!isTimedOut() &&
		(kind === 'server-route' ||
			kind === 'composable' ||
			kind === 'provider' ||
			kind === 'other')
	) {
		const queryRes = analyzeEmbeddedQueries(relPath, content)
		if (queryRes.queries.length > 0) {
			if (!database) database = {}
			database.queries = queryRes.queries
		}
	}

	if (
		!isTimedOut() &&
		(kind === 'type-declaration' ||
			kind === 'server-route' ||
			kind === 'composable' ||
			kind === 'provider' ||
			kind === 'vue-component' ||
			kind === 'vue-page' ||
			kind === 'other')
	) {
		const typeRes = analyzeTypesAndClasses(relPath, content, { deadlineMs })
		if (typeRes.types.length > 0) {
			typesList = typeRes.types
		}
	}

	const testFact = !isTimedOut() && kind === 'test' ? analyzeTestFile(relPath, content, root, packageCache, { deadlineMs }) : undefined

	let localeKeys: ILocaleKeyFact[] | undefined
	if (!isTimedOut() && kind === 'locale') {
		const localeRes = analyzeLocaleFile(relPath, content, deadlineMs)
		if (localeRes.localeKeys.length > 0) {
			localeKeys = localeRes.localeKeys
		}
	}

	let autoImportedCalls: string[] | undefined
	let provides: IProvideInjectFact[] | undefined
	let injects: IProvideInjectFact[] | undefined
	let i18nCalls: II18nCallFact[] | undefined
	let callSites: ICallSiteFact[] | undefined
	let receiverTypes: Record<string, string> | undefined
	let httpCalls: IHttpCallFact[] | undefined

	const isScriptOrVueSource =
		kind === 'vue-page' ||
		kind === 'vue-component' ||
		kind === 'composable' ||
		kind === 'provider' ||
		kind === 'server-route' ||
		(kind === 'other' && /\.(vue|ts|js|mjs)$/i.test(relPath))

	if (!isTimedOut() && isScriptOrVueSource) {
		const importedLocals = new Set<string>()
		for (const imp of imports) {
			for (const spec of imp.specifiers) {
				importedLocals.add(spec.local)
			}
		}
		const declaredLocals = new Set<string>(exportsSet)
		if (typesList) {
			for (const t of typesList) {
				declaredLocals.add(t.name)
			}
		}

		const compRes = analyzeVueCompositionCalls(relPath, content, importedLocals, declaredLocals)
		if (compRes.autoImportedCalls.length > 0) autoImportedCalls = compRes.autoImportedCalls
		if (compRes.provides.length > 0) provides = compRes.provides
		if (compRes.injects.length > 0) injects = compRes.injects

		if (!isTimedOut()) {
			const callRes = analyzeCallSites(relPath, content, typesList ?? [], { deadlineMs })
			if (callRes.callSites.length > 0) callSites = callRes.callSites
			if (callRes.receiverTypes) receiverTypes = callRes.receiverTypes
		}

		if (!isTimedOut()) {
			const extractedHttp = extractClientHttpCalls(relPath, content, typesList ?? [], { deadlineMs })
			if (extractedHttp.length > 0) httpCalls = extractedHttp
		}

		if (!isTimedOut()) {
			const extractedI18n = extractI18nCalls(relPath, content)
			if (extractedI18n.length > 0) {
				i18nCalls = extractedI18n
			}
		}
	}

	const facts: IFileFacts = {
		kind,
		components: customComponents,
		componentUsages,
		declaredProps,
		declaredEmits,
		declaredSlots,
		templateRange,
		scriptRange,
		scriptIsSetup,
		styleRanges,
		routes,
		httpCalls,
		styles,
		styleBlocks,
		database,
		types: typesList,
		callSites,
		receiverTypes,
		autoImportedCalls,
		provides,
		injects,
		localeKeys,
		i18nCalls,
		todoTasks: todoSet.size > 0 ? Array.from(todoSet) : undefined,
		referencedFiles,
		annotations: annotations.length > 0 ? annotations : undefined,
		...(testFact ? { test: testFact } : {})
	}

	for (const enricher of enrichers) {
		if (isTimedOut()) break
		enricher.enrichFileFacts?.(relPath, content, facts, { root: root || '', packageCache })
	}

	return {
		imports,
		exports: Array.from(exportsSet),
		facts
	}
}
