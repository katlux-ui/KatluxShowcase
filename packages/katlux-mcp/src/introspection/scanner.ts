/**
 * Workspace scanner & lazy external type declaration extractor for Katlux MCP introspection.
 * Strictly read-only, never walks node_modules, respects .gitignore, excludes secrets and non-source files.
 */

import { resolve, relative, dirname, basename, extname, join } from 'node:path'
import { readdirSync, existsSync, statSync, readFileSync, type Dirent } from 'node:fs'
import { safeReadFile, isDenylistedPath, isDescendantOf } from '../utils/pathConfinement.js'
import { GitIgnoreMatcher } from './gitignore.js'
import type {
	IFileRecord,
	IFileImport,
	IFileFacts,
	TFileKind,
	IExternalTypeDeclaration,
	IExternalField,
	IExternalMethod,
	ISkippedStats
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

	// 3. Project manifests
	if (
		base === 'package.json' ||
		/^nuxt\.config\.(ts|js|mjs)$/.test(base) ||
		/^app\.config\.(ts|js|mjs)$/.test(base)
	) {
		return { inspectable: true, kind: 'config', extGroup: 'tsJs' }
	}

	// 4. Todo Markdown context
	if (normalized.startsWith('todo/') && ext === '.md') {
		return { inspectable: true, kind: 'todo', extGroup: 'todoMd' }
	}

	// 5. Code, templates and styles
	if (ext === '.vue') {
		const isPage = normalized.includes('/pages/') || normalized.startsWith('pages/')
		const isComponent = normalized.includes('/components/') || normalized.startsWith('components/')
		return {
			inspectable: true,
			kind: isPage ? 'vue-page' : isComponent ? 'vue-component' : 'vue-component',
			extGroup: 'vue'
		}
	}

	if (ext === '.ts' || ext === '.js' || ext === '.mjs') {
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
		return { inspectable: true, kind: 'other', extGroup: 'scssCss' }
	}

	if (ext === '.sql') {
		return { inspectable: true, kind: 'sql', extGroup: 'sqlPrisma' }
	}

	if (ext === '.prisma') {
		return { inspectable: true, kind: 'prisma', extGroup: 'sqlPrisma' }
	}

	return { inspectable: false, extGroup: 'other' }
}

/**
 * Extracts basic facts, imports, and exports from source code without retaining AST or full code in memory.
 */
export function extractBasicFileFacts(relPath: string, content: string, kind: TFileKind): {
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

		// Resolve relative local imports
		let resolvedPath: string | undefined
		if (source.startsWith('.')) {
			const joined = join(fileDir, source).replace(/\\/g, '/')
			resolvedPath = joined.startsWith('./') ? joined.slice(2) : joined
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

	// 3. Extract Katlux components (K[A-Z][a-zA-Z0-9]*)
	const katluxComponentsSet = new Set<string>()
	const kCompRegex = /\b(K[A-Z][a-zA-Z0-9]+)\b/g
	while ((match = kCompRegex.exec(content)) !== null) {
		katluxComponentsSet.add(match[1])
	}

	// 4. Extract CSS custom properties (--k-*)
	const tokensSet = new Set<string>()
	const tokenRegex = /--k-[a-zA-Z0-9-_]+/g
	while ((match = tokenRegex.exec(content)) !== null) {
		tokensSet.add(match[0])
	}

	// 5. Extract TODO task references (TASK-xxx, BUG-xxx, DEBT-xxx, RFC-xxx)
	const todoSet = new Set<string>()
	const todoRegex = /\b(TASK-\d+(?:-\d+)?|BUG-\d+|DEBT-\d+|RFC-\d+)\b/g
	while ((match = todoRegex.exec(content)) !== null) {
		todoSet.add(match[0])
	}

	// 6. Extract Provider usages (C*DataProvider or useDataProvider)
	const providers: Array<{ name: string; type: string }> = []
	const providerRegex = /([a-zA-Z0-9_$]+)\s*=\s*new\s+(C[A-Z][a-zA-Z0-9]*DataProvider)\b/g
	while ((match = providerRegex.exec(content)) !== null) {
		providers.push({ name: match[1], type: match[2] })
	}

	// 7. Extract Server Route endpoints if in server/
	const routes: Array<{ path: string; method?: string }> = []
	if (kind === 'server-route') {
		const norm = relPath.replace(/\\/g, '/')
		const matchRoute = norm.match(/server\/(?:api|routes)\/(.+)\.(ts|js|mjs)$/)
		if (matchRoute) {
			const routeFile = matchRoute[1]
			// Check for method suffixes (e.g. list.post, [id].get)
			const parts = routeFile.split('.')
			let method: string | undefined
			let routeName = routeFile
			if (['get', 'post', 'put', 'patch', 'delete'].includes(parts[parts.length - 1].toLowerCase())) {
				method = parts.pop()!.toUpperCase()
				routeName = parts.join('.')
			}
			routes.push({
				path: `/api/${routeName.replace(/\[([^\]]+)\]/g, ':$1')}`,
				method
			})
		}
	}

	const facts: IFileFacts = {
		kind,
		katluxComponents: katluxComponentsSet.size > 0 ? Array.from(katluxComponentsSet) : undefined,
		providers: providers.length > 0 ? providers : undefined,
		routes: routes.length > 0 ? routes : undefined,
		styles: tokensSet.size > 0 ? { tokens: Array.from(tokensSet) } : undefined,
		todoTasks: todoSet.size > 0 ? Array.from(todoSet) : undefined
	}

	return {
		imports,
		exports: exportsList,
		facts
	}
}

export interface IWalkOptions {
	yieldEvery?: number
}

/**
 * Asynchronously walks the project workspace, respecting .gitignore,
 * skipping excluded directories (node_modules, .nuxt, etc.), secrets, and non-source files.
 * Yields every 50 files so stdio and event loop are never blocked.
 */
export async function walkProjectWorkspace(
	root: string,
	onFile: (relPath: string, stat: { mtimeMs: number; size: number }) => Promise<void> | void,
	options: IWalkOptions = {}
): Promise<{ totalWalked: number; skipped: ISkippedStats }> {
	const yieldEvery = options.yieldEvery ?? 50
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

	async function walkDir(currentDir: string, relDir: string): Promise<void> {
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

				fileCounter++
				if (fileCounter % yieldEvery === 0) {
					await new Promise((res) => setImmediate(res))
				}

				await onFile(entryRelPath, stat)
			}
		}
	}

	await walkDir(root, '')
	return { totalWalked: fileCounter, skipped }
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
 * Parses an external .d.ts content to extract declaration metadata for symbolName,
 * including JSDoc @deprecated tags on the symbol or individual fields/methods.
 */
function parseTypeDeclarationFromDts(
	packageName: string,
	symbolName: string,
	filePath: string,
	dtsContent: string
): IExternalTypeDeclaration | null {
	// Pattern to match interface, type, class, or enum
	const symbolPattern = new RegExp(
		`((?:\\/\\*\\*[\\s\\S]*?\\*\\/\\s*)?)(?:export\\s+)?(interface|type|class|enum)\\s+${symbolName}\\b([^{;]*)(?:\\{([\\s\\S]*?)\\})?`,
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
