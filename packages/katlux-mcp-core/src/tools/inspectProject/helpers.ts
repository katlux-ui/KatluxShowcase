/**
 * Shared workspace index lookup, package metadata, database alteration, and test discovery helpers.
 */

import { basename, dirname } from 'node:path'
import { WorkspaceFS } from '../../utils/workspaceFs.js'
import { parseMigrationPrefix, compareMigrationInfos } from '../../introspection/analyzers/sql.js'
import type {
	IWorkspaceIndex,
	IFileRecord,
	IDatabaseAlteration
} from '../../introspection/types.js'
import type { ICollectRelatedTestsOptions } from '../../types/tools.js'

const DETECTED_FRAMEWORK_PACKAGES = new Set([
	'nuxt',
	'vue',
	'next',
	'react',
	'svelte',
	'@sveltejs/kit',
	'astro',
	'typescript'
])

interface IPackageJsonContent {
	private?: unknown
	name?: unknown
	version?: unknown
	dependencies?: Record<string, unknown>
	devDependencies?: Record<string, unknown>
}

function collectDepsFromPkgJson(
	content: IPackageJsonContent,
	frameworks: Record<string, string>,
	katluxPackages: Record<string, string>,
	includeSelfPackage: boolean = false
): void {
	if (
		includeSelfPackage &&
		content.private !== true &&
		typeof content.name === 'string' &&
		content.name.startsWith('@katlux/') &&
		typeof content.version === 'string' &&
		!katluxPackages[content.name]
	) {
		katluxPackages[content.name] = content.version
	}
	const allDeps = {
		...(content.dependencies || {}),
		...(content.devDependencies || {})
	}
	for (const [name, ver] of Object.entries(allDeps)) {
		const verStr = String(ver)
		if (DETECTED_FRAMEWORK_PACKAGES.has(name)) {
			if (!frameworks[name]) frameworks[name] = verStr
		} else if (name.startsWith('@katlux/') && verStr !== '*' && !verStr.startsWith('workspace:')) {
			if (!katluxPackages[name]) katluxPackages[name] = verStr
		}
	}
}

function expandWorkspacePackageJsonPaths(wfs: WorkspaceFS, rawWorkspaces: unknown[]): string[] {
	const paths: string[] = []
	for (const entry of rawWorkspaces) {
		if (typeof entry !== 'string') continue
		const norm = entry.replace(/\\/g, '/').replace(/\/+$/, '')
		if (!norm || norm.startsWith('!') || norm.includes('..')) continue
		if (norm.endsWith('/*') || norm.endsWith('/**')) {
			const parentRel = norm.replace(/\/\*+$/, '')
			try {
				if (!wfs.exists(parentRel)) continue
				const dirents = wfs
					.readdir(parentRel)
					.filter(d => d.isDirectory() && !d.name.startsWith('.'))
					.sort((a, b) => a.name.localeCompare(b.name))
				for (const d of dirents) {
					const memberPkgRel = `${parentRel}/${d.name}/package.json`
					try {
						if (wfs.exists(memberPkgRel)) paths.push(memberPkgRel)
					} catch {
						// ignore confined/broken member symlink
					}
				}
			} catch {
				// ignore unreadable workspace parent
			}
		} else {
			const memberPkgRel = `${norm}/package.json`
			try {
				if (wfs.exists(memberPkgRel)) paths.push(memberPkgRel)
			} catch {
				// ignore confined/broken member symlink
			}
		}
	}
	return paths
}

export function getProjectPackageInfo(root: string): {
	frameworks: Record<string, string>
	katluxPackages: Record<string, string>
} {
	const frameworks: Record<string, string> = {}
	const katluxPackages: Record<string, string> = {}

	try {
		const wfs = new WorkspaceFS(root, { trustedRoot: true })
		if (wfs.exists('package.json')) {
			const content = JSON.parse(wfs.readFile('package.json', 'utf-8'))
			collectDepsFromPkgJson(content, frameworks, katluxPackages, false)

			const rawWorkspaces = Array.isArray(content.workspaces)
				? content.workspaces
				: Array.isArray(content.workspaces?.packages)
					? content.workspaces.packages
					: []
			if (rawWorkspaces.length > 0) {
				for (const memberPkgRel of expandWorkspacePackageJsonPaths(wfs, rawWorkspaces)) {
					try {
						const memberPkg = JSON.parse(wfs.readFile(memberPkgRel, 'utf-8'))
						collectDepsFromPkgJson(memberPkg, frameworks, katluxPackages, true)
					} catch {
						// ignore malformed member package.json
					}
				}
			}
		}
	} catch {
		// ignore
	}

	return { frameworks, katluxPackages }
}

export function getWorkspacePackagePrefixes(root: string): string[] {
	try {
		const wfs = new WorkspaceFS(root, { trustedRoot: true })
		if (!wfs.exists('package.json')) return []
		const pkg = JSON.parse(wfs.readFile('package.json', 'utf-8'))
		const rawWorkspaces = Array.isArray(pkg.workspaces)
			? pkg.workspaces
			: Array.isArray(pkg.workspaces?.packages)
				? pkg.workspaces.packages
				: []
		const prefixes: string[] = []
		for (const pattern of rawWorkspaces) {
			if (typeof pattern !== 'string') continue
			const norm = pattern.replace(/\\/g, '/').replace(/\/+$/, '')
			if (norm === 'packages/*' || norm === 'packages/**') {
				prefixes.push('packages/')
			} else if (norm.startsWith('packages/')) {
				const clean = norm.replace(/\/\*+$/, '')
				prefixes.push(`${clean}/`)
			}
		}
		return prefixes
	} catch {
		return []
	}
}

export function isWorkspacePackagePath(filePath: string, prefixes: string[]): boolean {
	return prefixes.some(prefix => filePath.startsWith(prefix))
}

export function getAppCallers(index: IWorkspaceIndex, filePath: string): string[] {
	const fileNode = index.graph.getNode(filePath)
	if (!fileNode) return []
	const callers = new Set<string>()
	for (const callerId of fileNode.usedBy) {
		const [callerFile] = callerId.split('#')
		if (!callerFile || callerFile === filePath) continue
		const callerRec = index.files.get(callerFile)
		if (!callerRec) continue
		if (callerRec.facts.kind === 'test' || callerRec.facts.kind === 'todo') continue
		callers.add(callerFile)
	}
	return Array.from(callers).sort()
}

export function getTableAlterations(index: IWorkspaceIndex, tableName: string): IDatabaseAlteration[] {
	const alts: IDatabaseAlteration[] = []
	for (const rec of index.files.values()) {
		if (rec.facts.database?.alterations) {
			for (const a of rec.facts.database.alterations) {
				if (a.tableName === tableName && a.direction !== 'down') {
					alts.push(a)
				}
			}
		}
	}
	alts.sort((a, b) => {
		const pa = parseMigrationPrefix(a.filePath)
		const pb = parseMigrationPrefix(b.filePath)
		if (pa.isMigration !== pb.isMigration) return pa.isMigration ? 1 : -1
		const cmp = compareMigrationInfos(pa, pb)
		if (cmp !== 0) return cmp
		return a.line - b.line
	})
	return alts
}

export function getTableSeedCount(index: IWorkspaceIndex, tableName: string): number {
	let count = 0
	for (const rec of index.files.values()) {
		if (rec.facts.database?.seedInserts?.[tableName]) {
			count += rec.facts.database.seedInserts[tableName]
		}
	}
	return count
}

function stripCodeExt(filePath: string): string {
	return basename(filePath).replace(/\.(vue|ts|js|mjs)$/i, '').toLowerCase()
}

function stripTestExt(filePath: string): string {
	return basename(filePath).replace(/\.(spec|test)\.(ts|js|mjs)$/i, '').toLowerCase()
}

function resolveImportPathForMatch(filePath: string, files: Map<string, IFileRecord>): string | undefined {
	if (files.has(filePath)) return filePath
	if (filePath.endsWith('.js') && files.has(`${filePath.slice(0, -3)}.ts`)) {
		return `${filePath.slice(0, -3)}.ts`
	}
	for (const ext of ['.ts', '.js', '.mjs', '.vue', '/index.ts', '/index.js', '/index.vue']) {
		if (files.has(`${filePath}${ext}`)) return `${filePath}${ext}`
	}
	return undefined
}

const GENERIC_FILE_STEMS = new Set([
	'index',
	'types',
	'utils',
	'helpers',
	'constants',
	'config',
	'common',
	'shared',
	'schema',
	'models'
])

function isBarrelFilename(filePath: string): boolean {
	return /^index\.(ts|mts|cts|js|mjs|cjs|tsx|jsx)$/i.test(basename(filePath))
}

export function collectRelatedTests(
	index: IWorkspaceIndex,
	seedFiles: Set<string>,
	matchedFiles: Set<string>,
	matchedTests: Set<string>,
	options?: ICollectRelatedTestsOptions
): void {
	const directFiles = options?.directFileMatches ?? new Set<string>()
	const targetLower = options?.targetLower

	const nonBarrelSeedFiles = new Set<string>()
	const indirectBarrelSeeds = new Set<string>()
	for (const sf of seedFiles) {
		if (isBarrelFilename(sf) && !directFiles.has(sf)) {
			indirectBarrelSeeds.add(sf)
		} else {
			nonBarrelSeedFiles.add(sf)
		}
	}

	const primarySourceFiles =
		nonBarrelSeedFiles.size > 0
			? nonBarrelSeedFiles
			: seedFiles.size > 0
				? seedFiles
				: new Set(Array.from(matchedFiles).filter(mf => !isBarrelFilename(mf) || directFiles.has(mf)))

	const relevantExports = new Set<string>()
	for (const sf of primarySourceFiles) {
		const rec = index.files.get(sf)
		if (rec) {
			for (const exp of rec.exports) relevantExports.add(exp.toLowerCase())
		}
	}

	const testImportMatchesBarrelTarget = (testRec: IFileRecord, barrelFile: string): boolean => {
		for (const imp of testRec.imports) {
			if (!imp.resolvedPath) continue
			const resolved = resolveImportPathForMatch(imp.resolvedPath, index.files)
			if (resolved !== barrelFile) continue
			if (imp.specifiers.some(s => s.imported === '*')) return true
			if (
				imp.specifiers.some(s => {
					const impLower = s.imported.toLowerCase()
					const locLower = s.local.toLowerCase()
					if (targetLower && (impLower.includes(targetLower) || locLower.includes(targetLower))) return true
					return relevantExports.has(impLower)
				})
			) {
				return true
			}
		}
		return false
	}

	// Include tests linked via Layer 2 testSummary coverage for primary seed source files
	if (index.testSummary) {
		for (const mf of primarySourceFiles) {
			const covering = index.testSummary.coverageBySource.get(mf)
			if (covering) {
				for (const t of covering) matchedTests.add(t)
			}
		}
		for (const bf of indirectBarrelSeeds) {
			const covering = index.testSummary.coverageBySource.get(bf)
			if (!covering) continue
			for (const t of covering) {
				const tRec = index.files.get(t)
				if (tRec && testImportMatchesBarrelTarget(tRec, bf)) {
					matchedTests.add(t)
				}
			}
		}
	}

	const seedEntries = Array.from(primarySourceFiles).map(seed => ({
		path: seed,
		dir: dirname(seed),
		base: basename(seed).toLowerCase(),
		stem: stripCodeExt(seed)
	}))

	for (const [testPath, testRec] of index.files.entries()) {
		if (testRec.facts.kind !== 'test') continue
		if (matchedTests.has(testPath)) continue

		let isRelated = false
		for (const imp of testRec.imports) {
			if (imp.resolvedPath) {
				const resolved = resolveImportPathForMatch(imp.resolvedPath, index.files)
				if (resolved) {
					if (primarySourceFiles.has(resolved)) {
						isRelated = true
						break
					}
					if (indirectBarrelSeeds.has(resolved) && testImportMatchesBarrelTarget(testRec, resolved)) {
						isRelated = true
						break
					}
					// Resolved to an unrelated workspace file; do not fall through to basename suffix matching
					continue
				}
			}
			const sourceLower = imp.source.toLowerCase()
			if (
				seedEntries.some(
					s =>
						s.stem.length > 3 &&
						!GENERIC_FILE_STEMS.has(s.stem) &&
						(sourceLower.endsWith(`/${s.stem}`) || sourceLower.endsWith(`/${s.base}`))
				)
			) {
				isRelated = true
				break
			}
		}

		// Also match mounted/referenced components from test or step files to seed Vue components
		if (!isRelated && testRec.facts.test?.mountedComponents?.length) {
			const mountedLower = new Set(testRec.facts.test.mountedComponents.map(c => c.toLowerCase()))
			if (seedEntries.some(s => !GENERIC_FILE_STEMS.has(s.stem) && mountedLower.has(s.stem))) {
				isRelated = true
			}
		}

		if (!isRelated && seedEntries.length > 0) {
			const testDir = dirname(testPath)
			const testStem = stripTestExt(testPath)
			for (const s of seedEntries) {
				const isSiblingDir =
					testDir === s.dir ||
					testDir === `${s.dir}/__tests__` ||
					(s.dir === '.' && testDir === '__tests__')
				const stemMatches = testStem === s.stem || testStem.startsWith(`${s.stem}.`)
				if (isSiblingDir && stemMatches) {
					isRelated = true
					break
				}
				if (!isSiblingDir && s.stem.length > 3 && !GENERIC_FILE_STEMS.has(s.stem) && stemMatches) {
					isRelated = true
					break
				}
			}
		}

		if (isRelated) {
			matchedTests.add(testPath)
		}
	}

	// Propagate from matched *.steps.* files to .feature files using relevant step definitions
	const matchedStepsFiles = new Set(
		Array.from(matchedTests).filter(t => index.files.get(t)?.facts.test?.testKind === 'bdd-steps')
	)
	if (matchedStepsFiles.size > 0) {
		const sliceComponentNames = new Set<string>()
		const sliceRoutes = new Set<string>()
		for (const sf of primarySourceFiles) {
			const rec = index.files.get(sf)
			if (rec?.facts.kind === 'vue-component') {
				sliceComponentNames.add(stripCodeExt(sf))
			}
			if (rec?.facts.routes) {
				for (const r of rec.facts.routes) sliceRoutes.add(r.path.toLowerCase())
			}
		}

		const relevantStepRangesByFile = new Map<string, Array<[number, number]> | 'all'>()
		for (const stepFile of matchedStepsFiles) {
			const stepRec = index.files.get(stepFile)
			const defs = stepRec?.facts.test?.stepDefinitions || []
			const directlyImportsPrimary = Boolean(
				stepRec?.imports.some(imp => {
					if (!imp.resolvedPath) return false
					const res = resolveImportPathForMatch(imp.resolvedPath, index.files)
					return Boolean(res && primarySourceFiles.has(res))
				})
			)
			const specificRanges: Array<[number, number]> = []
			for (const d of defs) {
				const patMatch = Boolean(targetLower && d.pattern.toLowerCase().includes(targetLower))
				const compMatch = Boolean(
					d.referencedComponents?.some(c => {
						const cl = c.toLowerCase()
						return (targetLower && cl.includes(targetLower)) || sliceComponentNames.has(cl)
					})
				)
				const routeMatch = Boolean(
					d.referencedRoutes?.some(r => {
						const rl = r.toLowerCase()
						return (targetLower && rl.includes(targetLower)) || sliceRoutes.has(rl)
					})
				)
				if (patMatch || compMatch || routeMatch) {
					specificRanges.push([d.lineStart, d.lineEnd])
				}
			}
			if (specificRanges.length > 0) {
				relevantStepRangesByFile.set(stepFile, specificRanges)
			} else if (directlyImportsPrimary && !/^common\.steps\./i.test(basename(stepFile))) {
				relevantStepRangesByFile.set(stepFile, 'all')
			}
		}

		for (const [testPath, testRec] of index.files.entries()) {
			if (testRec.facts.kind !== 'test' || matchedTests.has(testPath)) continue
			const feature = testRec.facts.test?.feature
			if (!feature) continue
			const usesMatchedSteps = feature.scenarios.some(sc =>
				sc.steps.some(st => {
					const def = st.matchedDefinition
					if (!def) return false
					const rule = relevantStepRangesByFile.get(def.filePath)
					if (!rule) return false
					if (rule === 'all') return true
					return rule.some(([start, end]) => def.lineStart === start && def.lineEnd === end)
				})
			)
			if (usesMatchedSteps) {
				matchedTests.add(testPath)
			}
		}
	}
}

