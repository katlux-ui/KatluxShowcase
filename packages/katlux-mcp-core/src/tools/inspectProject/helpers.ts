/**
 * Shared workspace index lookup, package metadata, database alteration, and test discovery helpers.
 */

import { resolve, basename, dirname } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import type {
	IWorkspaceIndex,
	IFileRecord,
	IDatabaseAlteration
} from '../../introspection/types.js'

export function getProjectPackageInfo(root: string): {
	frameworks: Record<string, string>
	katluxPackages: Record<string, string>
} {
	const frameworks: Record<string, string> = {}
	const katluxPackages: Record<string, string> = {}

	const pkgPath = resolve(root, 'package.json')
	if (existsSync(pkgPath)) {
		try {
			const content = JSON.parse(readFileSync(pkgPath, 'utf-8'))
			const allDeps = {
				...(content.dependencies || {}),
				...(content.devDependencies || {})
			}
			for (const [name, ver] of Object.entries(allDeps)) {
				if (name === 'nuxt' || name === 'vue' || name === 'typescript') {
					frameworks[name] = String(ver)
				} else if (name.startsWith('@katlux/')) {
					katluxPackages[name] = String(ver)
				}
			}
		} catch {
			// ignore
		}
	}

	return { frameworks, katluxPackages }
}

export function getWorkspacePackagePrefixes(root: string): string[] {
	const pkgPath = resolve(root, 'package.json')
	if (!existsSync(pkgPath)) return []
	try {
		const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'))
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
				if (a.tableName === tableName) {
					alts.push(a)
				}
			}
		}
	}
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

export function collectRelatedTests(
	index: IWorkspaceIndex,
	seedFiles: Set<string>,
	matchedFiles: Set<string>,
	matchedTests: Set<string>
): void {
	// Include any tests directly linked via Layer 2 testSummary coverage or ProjectGraph
	if (index.testSummary) {
		for (const mf of matchedFiles) {
			const covering = index.testSummary.coverageBySource.get(mf)
			if (covering) {
				for (const t of covering) matchedTests.add(t)
			}
		}
	}

	const seedEntries = Array.from(seedFiles).map(seed => ({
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
				if (resolved && matchedFiles.has(resolved)) {
					isRelated = true
					break
				}
			}
			const sourceLower = imp.source.toLowerCase()
			if (
				seedEntries.some(
					s =>
						s.stem.length > 3 &&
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
			if (seedEntries.some(s => mountedLower.has(s.stem))) {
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
				if (!isSiblingDir && s.stem.length > 3 && s.stem !== 'index' && stemMatches) {
					isRelated = true
					break
				}
			}
		}

		if (isRelated) {
			matchedTests.add(testPath)
		}
	}

	// Propagate from matched *.steps.* files to any .feature file that uses their step definitions
	const matchedStepsFiles = new Set(
		Array.from(matchedTests).filter(t => index.files.get(t)?.facts.test?.testKind === 'bdd-steps')
	)
	if (matchedStepsFiles.size > 0) {
		for (const [testPath, testRec] of index.files.entries()) {
			if (testRec.facts.kind !== 'test' || matchedTests.has(testPath)) continue
			const feature = testRec.facts.test?.feature
			if (!feature) continue
			const usesMatchedSteps = feature.scenarios.some(sc =>
				sc.steps.some(st => st.matchedDefinition && matchedStepsFiles.has(st.matchedDefinition.filePath))
			)
			if (usesMatchedSteps) {
				matchedTests.add(testPath)
			}
		}
	}
}

