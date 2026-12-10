/**
 * Passive test runner report ingestion & failure localization.
 * Reads existing Vitest/Jest JSON, Playwright JSON, or JUnit XML report files
 * without spawning test runner processes, then correlates failures to test blocks,
 * exercised source symbols, and working-tree semantic diffs (TASK-071).
 */

import { existsSync, readdirSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { safeReadFile } from '../../utils/pathConfinement.js'
import { computeWorkingTreeDiff } from '../git/semanticDiff.js'
import { flattenTestBlocks } from './testAnalyzer.js'
import type { IDiffSymbolChange } from '../git/types.js'
import type { IWorkspaceIndex } from '../types.js'

export interface ITestFailureFact {
	reportPath: string
	reportFormat: 'vitest-json' | 'playwright-json' | 'junit-xml'
	file: string
	line?: number
	title: string
	error: string
}

export interface ICorrelatedModifiedSource {
	filePath: string
	status: string
	symbols: Array<{
		name: string
		kind: string
		change: string
		lineStart?: number
		lineEnd?: number
		matchesImportedSymbol: boolean
	}>
}

export interface ICorrelatedTestFailure {
	failure: ITestFailureFact
	matchedTestFile?: string
	matchedBlock?: {
		kind: string
		title: string
		lineStart: number
		lineEnd: number
	}
	exercisedSources: string[]
	modifiedSources: ICorrelatedModifiedSource[]
	isStaleReport?: boolean
}

export interface ITestReportDiscoveryResult {
	checkedPaths: string[]
	reportsFound: Array<{ path: string; format: ITestFailureFact['reportFormat']; mtimeMs: number }>
	failures: ITestFailureFact[]
}

const STANDARD_REPORT_FILES = [
	'.vitest-results.json',
	'vitest-results.json',
	'test-results.json',
	'junit.xml',
	'test-results/junit.xml',
	'reports/junit.xml',
	'playwright-report/results.json'
]

const STANDARD_REPORT_DIRS = ['test-results', 'playwright-report', 'reports']
const MAX_REPORT_BYTES = 2 * 1024 * 1024

function stripAnsi(text: string): string {
	// eslint-disable-next-line no-control-regex -- Strip ANSI SGR escape sequences from test runner output
	return text.replace(/\x1b\[[0-9;]*m/g, '')
}

function summarizeError(raw: string): string {
	const cleaned = stripAnsi(raw).replace(/\r\n/g, '\n').trim()
	if (!cleaned) return 'Test failed'
	const lines = cleaned.split('\n').map(l => l.trim()).filter(Boolean)
	const summary = lines.slice(0, 2).join(' — ')
	return summary.length > 200 ? `${summary.slice(0, 197)}...` : summary
}

function normalizeReportFilePath(root: string, rawPath: string): string {
	if (!rawPath) return ''
	const normRaw = rawPath.replace(/\\/g, '/')
	if (isAbsolute(rawPath)) {
		const rel = relative(resolve(root), resolve(rawPath)).replace(/\\/g, '/')
		if (!rel.startsWith('..') && !isAbsolute(rel)) return rel
	}
	return normRaw.replace(/^\.\//, '')
}

function unescapeXml(str: string): string {
	return str
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
}

function parseXmlAttributes(attrText: string): Record<string, string> {
	const attrs: Record<string, string> = {}
	const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
	let m: RegExpExecArray | null
	while ((m = attrRegex.exec(attrText)) !== null) {
		attrs[m[1]] = unescapeXml(m[2] ?? m[3] ?? '')
	}
	return attrs
}

interface IVitestJsonAssertion {
	status?: unknown
	fullName?: unknown
	title?: unknown
	location?: { line?: unknown } | null
	failureMessages?: unknown[]
}

interface IVitestJsonSuite {
	name?: unknown
	message?: unknown
	assertionResults?: IVitestJsonAssertion[]
}

interface IVitestJsonReport {
	testResults?: IVitestJsonSuite[]
}

interface IPlaywrightTestResult {
	status?: unknown
	error?: { message?: unknown } | null
	errors?: Array<{ message?: unknown } | null>
}

interface IPlaywrightSpecTest {
	status?: unknown
	results?: IPlaywrightTestResult[]
}

interface IPlaywrightSpec {
	file?: unknown
	line?: unknown
	title?: unknown
	ok?: unknown
	tests?: IPlaywrightSpecTest[]
}

interface IPlaywrightSuite {
	file?: unknown
	title?: unknown
	specs?: IPlaywrightSpec[]
	suites?: IPlaywrightSuite[]
}

interface IPlaywrightJsonReport {
	suites?: IPlaywrightSuite[]
}

export function parseVitestOrJestJsonReport(
	root: string,
	reportPath: string,
	parsed: IVitestJsonReport | Record<string, unknown>
): ITestFailureFact[] {
	const failures: ITestFailureFact[] = []
	const testResults = (parsed as IVitestJsonReport).testResults
	if (!Array.isArray(testResults)) return failures

	for (const suite of testResults) {
		const suiteFile = normalizeReportFilePath(root, String(suite?.name || ''))
		if (!Array.isArray(suite?.assertionResults)) continue

		for (const assertion of suite.assertionResults) {
			if (assertion?.status !== 'failed') continue
			const title = String(assertion.fullName || assertion.title || 'Unnamed test').trim()
			const line = typeof assertion.location?.line === 'number' ? assertion.location.line : undefined
			const rawError = Array.isArray(assertion.failureMessages) && assertion.failureMessages.length > 0
				? String(assertion.failureMessages[0])
				: String(suite.message || 'Assertion failed')
			failures.push({
				reportPath,
				reportFormat: 'vitest-json',
				file: suiteFile,
				...(line !== undefined ? { line } : {}),
				title,
				error: summarizeError(rawError)
			})
		}
	}

	return failures
}

export function parsePlaywrightJsonReport(
	root: string,
	reportPath: string,
	parsed: IPlaywrightJsonReport | Record<string, unknown>
): ITestFailureFact[] {
	const failures: ITestFailureFact[] = []
	const suites = (parsed as IPlaywrightJsonReport).suites
	if (!Array.isArray(suites)) return failures

	const walkSuite = (suite: IPlaywrightSuite, titleTrail: string[], inheritedFile?: string) => {
		const currentFile = suite?.file ? normalizeReportFilePath(root, String(suite.file)) : inheritedFile
		const nextTrail = suite?.title && suite.title !== suite.file
			? [...titleTrail, String(suite.title)]
			: titleTrail

		if (Array.isArray(suite?.specs)) {
			for (const spec of suite.specs) {
				const specFile = spec?.file ? normalizeReportFilePath(root, String(spec.file)) : (currentFile || '')
				const specLine = typeof spec?.line === 'number' ? spec.line : undefined
				const specTitle = [...nextTrail, String(spec?.title || 'Unnamed spec')].filter(Boolean).join(' > ')

				if (Array.isArray(spec?.tests)) {
					for (const t of spec.tests) {
						const results = Array.isArray(t?.results) ? t.results : []
						const failedResult = results.find(
							(r: IPlaywrightTestResult) => r?.status === 'failed' || r?.status === 'timedOut' || r?.status === 'interrupted'
						)
						const isUnexpected = t?.status === 'unexpected' || spec?.ok === false
						if (failedResult || isUnexpected) {
							const rawMsg =
								failedResult?.error?.message ||
								failedResult?.errors?.[0]?.message ||
								'Playwright test failed'
							failures.push({
								reportPath,
								reportFormat: 'playwright-json',
								file: specFile,
								...(specLine !== undefined ? { line: specLine } : {}),
								title: specTitle,
								error: summarizeError(String(rawMsg))
							})
						}
					}
				}
			}
		}

		if (Array.isArray(suite?.suites)) {
			for (const child of suite.suites) {
				walkSuite(child, nextTrail, currentFile)
			}
		}
	}

	for (const topSuite of suites) {
		walkSuite(topSuite, [], undefined)
	}

	return failures
}

export function parseJunitXmlReport(
	root: string,
	reportPath: string,
	xmlContent: string
): ITestFailureFact[] {
	const failures: ITestFailureFact[] = []
	const testcaseRegex = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/gi
	let m: RegExpExecArray | null

	while ((m = testcaseRegex.exec(xmlContent)) !== null) {
		const tcAttrs = parseXmlAttributes(m[1] || '')
		const body = m[2] || ''
		if (!body) continue

		const failMatch = body.match(/<(failure|error)\b([^>]*)>([\s\S]*?)<\/\1>/i)
		if (!failMatch) continue

		const failAttrs = parseXmlAttributes(failMatch[2] || '')
		const rawFile = tcAttrs.file || tcAttrs.classname || ''
		const line = tcAttrs.line ? Number.parseInt(tcAttrs.line, 10) : undefined
		const title = tcAttrs.name || tcAttrs.classname || 'Unnamed testcase'
		const errText = failAttrs.message || failMatch[3] || `${failMatch[1]} in ${title}`

		failures.push({
			reportPath,
			reportFormat: 'junit-xml',
			file: normalizeReportFilePath(root, rawFile),
			...(line !== undefined && !Number.isNaN(line) ? { line } : {}),
			title,
			error: summarizeError(unescapeXml(errText))
		})
	}

	return failures
}

export function discoverAndParseTestReports(
	root: string,
	explicitReportPath?: string
): ITestReportDiscoveryResult {
	const candidateSet = new Set<string>()
	const checkedPaths: string[] = []

	if (explicitReportPath) {
		const clean = explicitReportPath.trim().replace(/\\/g, '/').replace(/^\.\//, '')
		if (clean) candidateSet.add(clean)
	} else {
		for (const p of STANDARD_REPORT_FILES) candidateSet.add(p)
		for (const dirRel of STANDARD_REPORT_DIRS) {
			const absDir = resolve(root, dirRel)
			if (!existsSync(absDir)) continue
			try {
				for (const entry of readdirSync(absDir, { withFileTypes: true })) {
					if (entry.isFile() && (entry.name.endsWith('.json') || entry.name.endsWith('.xml'))) {
						candidateSet.add(`${dirRel}/${entry.name}`)
					}
				}
			} catch {
				// ignore unreadable directories
			}
		}
	}

	const reportsFound: ITestReportDiscoveryResult['reportsFound'] = []
	const failures: ITestFailureFact[] = []

	for (const relPath of Array.from(candidateSet).sort()) {
		checkedPaths.push(relPath)
		const content = safeReadFile(root, relPath, { maxSize: MAX_REPORT_BYTES })
		if (content === null) continue

		let mtimeMs = 0
		try {
			mtimeMs = statSync(join(root, relPath)).mtimeMs
		} catch {
			// ignore
		}

		if (relPath.endsWith('.xml')) {
			if (!content.includes('<testsuite') && !content.includes('<testcase')) continue
			reportsFound.push({ path: relPath, format: 'junit-xml', mtimeMs })
			failures.push(...parseJunitXmlReport(root, relPath, content))
			continue
		}

		try {
			const parsed = JSON.parse(content)
			if (parsed && Array.isArray(parsed.testResults)) {
				reportsFound.push({ path: relPath, format: 'vitest-json', mtimeMs })
				failures.push(...parseVitestOrJestJsonReport(root, relPath, parsed))
			} else if (parsed && Array.isArray(parsed.suites)) {
				reportsFound.push({ path: relPath, format: 'playwright-json', mtimeMs })
				failures.push(...parsePlaywrightJsonReport(root, relPath, parsed))
			}
		} catch {
			// ignore non-report JSON
		}
	}

	return { checkedPaths, reportsFound, failures }
}

function findMatchingTestRecordPath(index: IWorkspaceIndex, reportFile: string): string | undefined {
	if (!reportFile) return undefined
	if (index.files.has(reportFile)) return reportFile

	const lower = reportFile.toLowerCase()
	for (const key of index.files.keys()) {
		const keyLower = key.toLowerCase()
		if (keyLower.endsWith(`/${lower}`) || lower.endsWith(`/${keyLower}`)) {
			return key
		}
	}
	return undefined
}

function findEnclosingBlock(
	index: IWorkspaceIndex,
	testFilePath: string,
	line?: number,
	title?: string
): ICorrelatedTestFailure['matchedBlock'] {
	const rec = index.files.get(testFilePath)
	const tf = rec?.facts.test
	if (!tf) return undefined

	if (tf.feature) {
		const byLine = line !== undefined
			? tf.feature.scenarios.find(s => line >= s.lineStart && line <= s.lineEnd)
			: undefined
		const byTitle = title
			? tf.feature.scenarios.find(s => title.toLowerCase().includes(s.title.toLowerCase()))
			: undefined
		const matched = byLine || byTitle
		if (matched) {
			return {
				kind: matched.kind,
				title: matched.title,
				lineStart: matched.lineStart,
				lineEnd: matched.lineEnd
			}
		}
	}

	const flatBlocks = flattenTestBlocks(tf.blocks || [])
	if (flatBlocks.length === 0) return undefined

	if (line !== undefined) {
		const enclosing = flatBlocks
			.filter(b => line >= b.lineStart && line <= b.lineEnd)
			.sort((a, b) => (a.lineEnd - a.lineStart) - (b.lineEnd - b.lineStart))
		if (enclosing.length > 0) {
			const best = enclosing[0]
			return {
				kind: best.kind,
				title: best.title,
				lineStart: best.lineStart,
				lineEnd: best.lineEnd
			}
		}
	}

	if (title) {
		const titleLower = title.toLowerCase()
		const exactOrSuffix = flatBlocks
			.filter(b => titleLower === b.title.toLowerCase() || titleLower.endsWith(b.title.toLowerCase()))
			.sort((a, b) => b.title.length - a.title.length)
		if (exactOrSuffix.length > 0) {
			const best = exactOrSuffix[0]
			return {
				kind: best.kind,
				title: best.title,
				lineStart: best.lineStart,
				lineEnd: best.lineEnd
			}
		}
	}

	return undefined
}

/**
 * Discovers passive test reports in the workspace and correlates each failing test
 * with its indexed [Lstart-Lend] block, exercised source symbols, and working-tree diff.
 */
export function correlateFailingTests(
	index: IWorkspaceIndex,
	explicitReportPath?: string
): {
	discovery: ITestReportDiscoveryResult
	correlated: ICorrelatedTestFailure[]
} {
	const discovery = discoverAndParseTestReports(index.root, explicitReportPath)
	if (discovery.failures.length === 0) {
		return { discovery, correlated: [] }
	}

	const diff = computeWorkingTreeDiff(index, 'working')
	const diffByFile = new Map(diff.available ? diff.files.map(f => [f.path, f]) : [])
	const reportMtimeByPath = new Map(discovery.reportsFound.map(r => [r.path, r.mtimeMs]))

	const correlated: ICorrelatedTestFailure[] = discovery.failures.map(failure => {
		const matchedTestFile = findMatchingTestRecordPath(index, failure.file)
		const matchedBlock = matchedTestFile
			? findEnclosingBlock(index, matchedTestFile, failure.line, failure.title)
			: undefined

		const exercisedSources = matchedTestFile
			? (index.testSummary?.sourcesByTest.get(matchedTestFile) || [])
			: []

		const importedSymbolNamesByFile = new Map<string, Set<string>>()
		if (matchedTestFile) {
			const testRec = index.files.get(matchedTestFile)
			for (const imp of testRec?.imports || []) {
				const impResolved = imp.resolvedPath
				if (!impResolved) continue
				const resolved = exercisedSources.find(
					s => s === impResolved || s.startsWith(`${impResolved}.`) || s === impResolved.replace(/\.js$/, '.ts')
				)
				if (!resolved) continue
				if (!importedSymbolNamesByFile.has(resolved)) importedSymbolNamesByFile.set(resolved, new Set())
				for (const spec of imp.specifiers) {
					importedSymbolNamesByFile.get(resolved)!.add(spec.imported)
				}
			}
		}

		const modifiedSources: ICorrelatedModifiedSource[] = []
		let latestSourceMtime = 0

		for (const srcPath of exercisedSources) {
			const srcRec = index.files.get(srcPath)
			if (srcRec && srcRec.mtimeMs > latestSourceMtime) {
				latestSourceMtime = srcRec.mtimeMs
			}
			const fileDiff = diffByFile.get(srcPath)
			if (!fileDiff) continue

			const importedNames = importedSymbolNamesByFile.get(srcPath)
			const mappedSymbols = fileDiff.symbols.map((s: IDiffSymbolChange) => ({
				name: s.name,
				kind: s.kind,
				change: s.change,
				lineStart: s.lineStart,
				lineEnd: s.lineEnd,
				matchesImportedSymbol: Boolean(importedNames?.has(s.name))
			}))

			modifiedSources.push({
				filePath: srcPath,
				status: fileDiff.status,
				symbols: mappedSymbols
			})
		}

		const reportMtime = reportMtimeByPath.get(failure.reportPath) || 0
		const isStaleReport = Boolean(reportMtime > 0 && latestSourceMtime > reportMtime + 5000)

		return {
			failure,
			matchedTestFile,
			matchedBlock,
			exercisedSources,
			modifiedSources,
			...(isStaleReport ? { isStaleReport } : {})
		}
	})

	return { discovery, correlated }
}

