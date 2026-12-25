#!/usr/bin/env node
/**
 * scripts/audit-test-coverage.mjs
 * Audits unit test coverage across the full Katlux workspace test layout
 * (`tests/`, `packages/<pkg>/tests/`, `apps/<app>/`), combining:
 *   1. Real test case & assertion density analysis across all Vitest suites
 *   2. Per-component and per-package V8 execution coverage from coverage/coverage-summary.json
 *
 * Usage:
 *   node scripts/audit-test-coverage.mjs
 *   node scripts/audit-test-coverage.mjs --v8
 *   node scripts/audit-test-coverage.mjs --json
 *   node scripts/audit-test-coverage.mjs --fail-under=75
 *   node scripts/audit-test-coverage.mjs --min-assertions=1 --fail-on-empty
 */

import { readdirSync, statSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { basename, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const IGNORED_DIRS = new Set([
	'node_modules',
	'dist',
	'.nuxt',
	'.output',
	'coverage',
	'fixtures',
	'.features-gen',
	'playwright-report',
	'test-results'
])

const EXCLUDED_TEST_ROOTS = ['tests/e2e/', 'tests/bdd/']

function toPosix(p) {
	return p.replace(/\\/g, '/')
}

function round1(num) {
	return Math.round(num * 10) / 10
}

/**
 * Strip comments and string literal contents in a single O(n) pass so
 * test/assertion patterns inside descriptions or comments are not counted.
 */
export function stripStringsAndComments(source) {
	const out = []
	const len = source.length
	let i = 0

	while (i < len) {
		const ch = source[i]
		const next = source[i + 1]

		// Line comment
		if (ch === '/' && next === '/') {
			i += 2
			while (i < len && source[i] !== '\n') i++
			continue
		}

		// Block comment
		if (ch === '/' && next === '*') {
			i += 2
			while (i < len && !(source[i] === '*' && source[i + 1] === '/')) i++
			i += 2
			continue
		}

		// Single, double, or template string literal
		if (ch === "'" || ch === '"' || ch === '`') {
			const quote = ch
			out.push(quote, quote)
			i++
			while (i < len) {
				const c = source[i]
				if (c === '\\') {
					i += 2
					continue
				}
				if (c === quote) {
					i++
					break
				}
				if (quote !== '`' && c === '\n') {
					break
				}
				i++
			}
			continue
		}

		out.push(ch)
		i++
	}

	return out.join('')
}

/**
 * Count describe blocks, active test cases, skipped/todo test cases, and assertions.
 */
export function analyzeTestFileContent(content) {
	const cleaned = stripStringsAndComments(content)
	const testMatches = cleaned.match(/\b(?:it|test)(?:\.(?:each|only|concurrent|sequential))?\b(?=\s*\()/g) || []
	const skippedMatches = cleaned.match(/\b(?:it|test)\.(?:skip|todo)(?:\.each)?\b(?=\s*\()/g) || []
	const expectMatches = cleaned.match(/\bexpect(?:\.soft)?\s*\(/g) || []
	const assertMatches = cleaned.match(/\bassert\.[a-zA-Z0-9_]+\s*\(/g) || []
	const describeMatches = cleaned.match(/\bdescribe(?:\.(?:each|only|skip))?\b(?=\s*\()/g) || []

	const testCases = testMatches.length
	const skippedTests = skippedMatches.length
	const assertions = expectMatches.length + assertMatches.length
	const describeBlocks = describeMatches.length
	const assertionsPerTest = testCases > 0 ? round1(assertions / testCases) : 0

	return {
		testCases,
		skippedTests,
		assertions,
		describeBlocks,
		assertionsPerTest
	}
}

function walkDirForTests(rootDir, currentDir, suffixFilter, outFiles) {
	if (!existsSync(currentDir)) return

	for (const entry of readdirSync(currentDir)) {
		if (IGNORED_DIRS.has(entry)) continue

		const fullPath = resolve(currentDir, entry)
		const stat = statSync(fullPath)
		const relPosix = toPosix(relative(rootDir, fullPath))

		if (stat.isDirectory()) {
			if (EXCLUDED_TEST_ROOTS.some(prefix => `${relPosix}/`.startsWith(prefix))) {
				continue
			}
			walkDirForTests(rootDir, fullPath, suffixFilter, outFiles)
		} else if (stat.isFile() && suffixFilter(relPosix)) {
			outFiles.push(relPosix)
		}
	}
}

/**
 * Discover all unit test files matching vitest.config.ts include patterns.
 */
export function discoverUnitTestFiles(rootDir) {
	const discovered = new Set()
	const isTestTs = (relPath) => relPath.endsWith('.test.ts')
	const isSpecTs = (relPath) => relPath.endsWith('.spec.ts')

	// 1. tests/**/*.test.ts (outside e2e/bdd/fixtures)
	const testsRoot = resolve(rootDir, 'tests')
	const rootTests = []
	walkDirForTests(rootDir, testsRoot, isTestTs, rootTests)
	for (const f of rootTests) discovered.add(f)

	// 2. packages/*/tests/**/*.spec.ts
	const packagesRoot = resolve(rootDir, 'packages')
	if (existsSync(packagesRoot)) {
		for (const pkg of readdirSync(packagesRoot)) {
			const pkgTestsDir = resolve(packagesRoot, pkg, 'tests')
			if (!existsSync(pkgTestsDir) || !statSync(pkgTestsDir).isDirectory()) continue
			const pkgTests = []
			walkDirForTests(rootDir, pkgTestsDir, isSpecTs, pkgTests)
			for (const f of pkgTests) discovered.add(f)
		}
	}

	// 3. apps/**/*.spec.ts
	const appsRoot = resolve(rootDir, 'apps')
	if (existsSync(appsRoot)) {
		const appTests = []
		walkDirForTests(rootDir, appsRoot, isSpecTs, appTests)
		for (const f of appTests) discovered.add(f)
	}

	return Array.from(discovered).sort()
}

/**
 * Classify a test file into its workspace bucket (e.g., packages/katlux-toolkit, tests/toolkit).
 */
export function classifyTestArea(relPath) {
	const parts = relPath.split('/')
	if (parts[0] === 'packages' && parts[1]) {
		return `packages/${parts[1]}`
	}
	if (parts[0] === 'apps' && parts[1]) {
		return `apps/${parts[1]}`
	}
	if (parts[0] === 'tests' && parts[1] === 'toolkit') {
		return 'tests/toolkit'
	}
	return 'tests/other'
}

/**
 * Discover all toolkit component names across components/ and presets/default/components/.
 */
export function discoverToolkitComponents(rootDir) {
	const dirsToScan = [
		resolve(rootDir, 'packages/katlux-toolkit/src/runtime/components'),
		resolve(rootDir, 'packages/katlux-toolkit/src/runtime/presets/default/components')
	]
	const names = new Set()

	for (const dir of dirsToScan) {
		if (!existsSync(dir)) continue
		for (const entry of readdirSync(dir)) {
			const fullPath = resolve(dir, entry)
			if (statSync(fullPath).isDirectory() && (entry.startsWith('K') || entry.startsWith('MultiTabs'))) {
				names.add(entry)
			}
		}
	}

	return Array.from(names).sort()
}

/**
 * Aggregate V8 coverage totals from an array of coverage-summary file entries.
 */
export function aggregateV8Metrics(entries) {
	if (!entries || entries.length === 0) return null

	const sums = {
		statements: { total: 0, covered: 0 },
		branches: { total: 0, covered: 0 },
		functions: { total: 0, covered: 0 },
		lines: { total: 0, covered: 0 }
	}

	for (const entry of entries) {
		for (const metric of Object.keys(sums)) {
			const m = entry?.[metric]
			if (m && typeof m.total === 'number' && typeof m.covered === 'number') {
				sums[metric].total += m.total
				sums[metric].covered += m.covered
			}
		}
	}

	const result = {}
	for (const [metric, { total, covered }] of Object.entries(sums)) {
		result[metric] = total > 0 ? round1((covered / total) * 100) : 100
	}
	return result
}

function readV8CoverageSummary(rootDir) {
	const summaryPath = resolve(rootDir, 'coverage/coverage-summary.json')
	if (!existsSync(summaryPath)) return null

	try {
		const rawSummary = JSON.parse(readFileSync(summaryPath, 'utf-8'))
		if (!rawSummary?.total) return null

		const normalizedFiles = new Map()
		for (const [absOrRelKey, data] of Object.entries(rawSummary)) {
			if (absOrRelKey === 'total') continue
			const relKey = toPosix(
				absOrRelKey.startsWith(rootDir)
					? relative(rootDir, absOrRelKey)
					: absOrRelKey
			).replace(/^\.\//, '')
			normalizedFiles.set(relKey, data)
		}

		return {
			total: {
				statements: rawSummary.total.statements?.pct ?? null,
				branches: rawSummary.total.branches?.pct ?? null,
				functions: rawSummary.total.functions?.pct ?? null,
				lines: rawSummary.total.lines?.pct ?? null
			},
			files: normalizedFiles
		}
	} catch {
		return null
	}
}

function isFileDedicatedToComponent(relPath, comp) {
	const fileName = basename(relPath).toLowerCase()
	const lowerComp = comp.toLowerCase()
	const lowerBase = (comp.startsWith('K') ? comp.slice(1) : comp).toLowerCase()

	if (
		fileName.startsWith(`${lowerComp}.`) ||
		fileName.startsWith(`${lowerComp}-`) ||
		fileName.startsWith(`${lowerBase}.`)
	) {
		return true
	}

	// Only attribute by parent directory if the filename does not name a distinct K* sub-component
	const startsWithOtherK = /^k[a-z0-9]+[.-]/.test(fileName) && !fileName.startsWith(lowerComp)
	if (!startsWithOtherK && relPath.toLowerCase().includes(`/${lowerComp}/`)) {
		return true
	}

	return false
}

function doesTestReferenceComponent(content, comp) {
	return (
		content.includes(`/components/${comp}/`) ||
		content.includes(`/${comp}.global.vue`) ||
		content.includes(`/${comp}.vue`) ||
		content.includes(`use${comp}Logic`) ||
		content.includes(`<${comp}`)
	)
}

function getComponentV8Entries(v8Files, comp, allComponents) {
	if (!v8Files) return []
	const entries = []
	const compSet = new Set(allComponents)

	for (const [relPath, metrics] of v8Files.entries()) {
		const presetPrefix = `packages/katlux-toolkit/src/runtime/presets/default/components/${comp}/`
		const corePrefix = `packages/katlux-toolkit/src/runtime/components/${comp}/`

		if (relPath.startsWith(presetPrefix)) {
			entries.push(metrics)
			continue
		}

		if (relPath.startsWith(corePrefix)) {
			const fileBase = basename(relPath).split('.')[0]
			if (fileBase !== comp && compSet.has(fileBase)) {
				continue
			}
			entries.push(metrics)
		}
	}

	return entries
}

/**
 * Run the full coverage and assertion audit across the workspace.
 */
export function runCoverageAudit(options = {}) {
	const rootDir = options.rootDir || process.cwd()
	const v8Data = readV8CoverageSummary(rootDir)
	const componentNames = discoverToolkitComponents(rootDir)
	const testFiles = discoverUnitTestFiles(rootDir)

	const analyzedTests = new Map()
	const areaStats = new Map()
	let totalTestCases = 0
	let totalSkippedTests = 0
	let totalAssertions = 0
	const zeroAssertionFiles = []

	for (const relPath of testFiles) {
		let content = ''
		try {
			content = readFileSync(resolve(rootDir, relPath), 'utf-8')
		} catch {
			content = ''
		}
		const metrics = analyzeTestFileContent(content)
		analyzedTests.set(relPath, { content, ...metrics })

		totalTestCases += metrics.testCases
		totalSkippedTests += metrics.skippedTests
		totalAssertions += metrics.assertions
		if (metrics.assertions === 0 || metrics.testCases === 0) {
			zeroAssertionFiles.push(relPath)
		}

		const area = classifyTestArea(relPath)
		if (!areaStats.has(area)) {
			areaStats.set(area, {
				area,
				files: 0,
				testCases: 0,
				skippedTests: 0,
				assertions: 0,
				zeroAssertionFiles: 0
			})
		}
		const bucket = areaStats.get(area)
		bucket.files += 1
		bucket.testCases += metrics.testCases
		bucket.skippedTests += metrics.skippedTests
		bucket.assertions += metrics.assertions
		if (metrics.assertions === 0 || metrics.testCases === 0) {
			bucket.zeroAssertionFiles += 1
		}
	}

	const areaBreakdown = Array.from(areaStats.values())
		.sort((a, b) => a.area.localeCompare(b.area))
		.map(b => ({
			...b,
			assertionsPerTest: b.testCases > 0 ? round1(b.assertions / b.testCases) : 0
		}))

	// Per-package V8 coverage
	const packageV8Coverage = []
	if (v8Data?.files) {
		const pkgEntries = new Map()
		for (const [relPath, metrics] of v8Data.files.entries()) {
			const match = relPath.match(/^packages\/([^/]+)\//)
			if (!match) continue
			const pkgName = match[1]
			if (!pkgEntries.has(pkgName)) pkgEntries.set(pkgName, [])
			pkgEntries.get(pkgName).push(metrics)
		}
		for (const [pkg, entries] of Array.from(pkgEntries.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
			packageV8Coverage.push({
				package: `@katlux/${pkg.replace(/^katlux-/, '')}`,
				...aggregateV8Metrics(entries)
			})
		}
	}

	// Per-component test + assertion + V8 coverage
	const componentReport = []
	let testedCount = 0

	for (const comp of componentNames) {
		const dedicatedFiles = []
		const secondaryFiles = []
		let dedicatedTestCases = 0
		let dedicatedAssertions = 0
		let hasEmptyDedicated = false

		for (const relPath of testFiles) {
			const info = analyzedTests.get(relPath)
			if (isFileDedicatedToComponent(relPath, comp)) {
				dedicatedFiles.push({
					file: relPath,
					testCases: info.testCases,
					assertions: info.assertions,
					assertionsPerTest: info.assertionsPerTest
				})
				dedicatedTestCases += info.testCases
				dedicatedAssertions += info.assertions
				if (info.testCases === 0 || info.assertions === 0) {
					hasEmptyDedicated = true
				}
			} else if (doesTestReferenceComponent(info.content, comp)) {
				secondaryFiles.push(relPath)
			}
		}

		const v8Entries = getComponentV8Entries(v8Data?.files, comp, componentNames)
		const v8 = aggregateV8Metrics(v8Entries)
		const hasSubstantiveDedicated = dedicatedFiles.some(f => f.testCases > 0 && f.assertions > 0)

		if (hasSubstantiveDedicated) {
			testedCount++
		}

		componentReport.push({
			component: comp,
			tested: hasSubstantiveDedicated,
			hasEmptyDedicated,
			dedicatedFileCount: dedicatedFiles.length,
			testCases: dedicatedTestCases,
			assertions: dedicatedAssertions,
			assertionsPerTest: dedicatedTestCases > 0 ? round1(dedicatedAssertions / dedicatedTestCases) : 0,
			v8,
			dedicatedFiles,
			secondaryFiles
		})
	}

	const totalComponents = componentNames.length
	const testedComponents = componentReport.filter(c => c.tested).map(c => c.component)
	const untestedComponents = componentReport.filter(c => !c.tested).map(c => c.component)

	return {
		v8Coverage: v8Data?.total || null,
		packageV8Coverage,
		suiteSummary: {
			totalFiles: testFiles.length,
			totalTestCases,
			totalSkippedTests,
			totalAssertions,
			assertionsPerTest: totalTestCases > 0 ? round1(totalAssertions / totalTestCases) : 0,
			zeroAssertionFiles,
			areas: areaBreakdown
		},
		totalComponents,
		testedCount,
		untestedCount: untestedComponents.length,
		componentCoveragePercent: totalComponents > 0 ? round1((testedCount / totalComponents) * 100) : 0,
		tested: testedComponents,
		untested: untestedComponents,
		details: componentReport
	}
}

/**
 * Evaluate CLI thresholds against the computed audit report.
 */
export function evaluateAuditThresholds(report, options = {}) {
	const failures = []
	const minThreshold = options.minThreshold ?? 0
	const metricThresholds = options.metricThresholds || {}
	const minAssertions = options.minAssertions ?? 0
	const failOnEmpty = Boolean(options.failOnEmpty)
	const v8RunFailed = Boolean(options.v8RunFailed)

	if (v8RunFailed) {
		failures.push('`npm run test:coverage` exited with a non-zero status.')
	}

	const hasMetricThresholds = Object.values(metricThresholds).some(v => typeof v === 'number' && v > 0)
	if (minThreshold > 0 || hasMetricThresholds) {
		if (!report.v8Coverage) {
			failures.push(
				`Cannot evaluate coverage threshold(s): coverage/coverage-summary.json not found. Run with --v8 or \`npm run test:coverage\` first.`
			)
		} else {
			const failingMetrics = Object.entries(report.v8Coverage)
				.filter(([metric, pct]) => {
					const required = Math.max(minThreshold, metricThresholds[metric] ?? 0)
					return required > 0 && (pct === null || pct < required)
				})
				.map(([metric, pct]) => {
					const required = Math.max(minThreshold, metricThresholds[metric] ?? 0)
					return `${metric}: ${pct ?? 'N/A'}% < ${required}%`
				})

			if (failingMetrics.length > 0) {
				failures.push(
					`V8 execution coverage is below minimum threshold (${failingMetrics.join(', ')})`
				)
			}
		}
	}

	if (failOnEmpty) {
		if (report.untestedCount > 0) {
			failures.push(
				`Components missing substantive unit tests (${report.untestedCount}): ${report.untested.join(', ')}`
			)
		}
		if (report.suiteSummary.zeroAssertionFiles.length > 0) {
			failures.push(
				`Test files with zero test cases or assertions (${report.suiteSummary.zeroAssertionFiles.length}): ${report.suiteSummary.zeroAssertionFiles.slice(0, 5).join(', ')}`
			)
		}
	}

	if (minAssertions > 0) {
		const lowAssertionComponents = report.details
			.filter(c => c.assertions < minAssertions)
			.map(c => `${c.component} (${c.assertions})`)
		if (lowAssertionComponents.length > 0) {
			failures.push(
				`Components below minimum assertion count (${minAssertions}): ${lowAssertionComponents.join(', ')}`
			)
		}
	}

	return {
		ok: failures.length === 0,
		failures
	}
}

function formatTextReport(report) {
	const lines = []
	lines.push('')
	lines.push('============================================================================')
	lines.push('         Katlux UI Toolkit — Workspace Test & Coverage Audit')
	lines.push('============================================================================\n')

	if (report.v8Coverage) {
		lines.push('--- Global V8 Execution Coverage (vitest --coverage) ---')
		lines.push(` Statements: ${report.v8Coverage.statements}%`)
		lines.push(` Branches:   ${report.v8Coverage.branches}%`)
		lines.push(` Functions:  ${report.v8Coverage.functions}%`)
		lines.push(` Lines:      ${report.v8Coverage.lines}%`)
	} else {
		lines.push('(No coverage/coverage-summary.json found. Run `npm run test:coverage` or pass `--v8` for V8 metrics.)')
	}

	if (report.packageV8Coverage.length > 0) {
		lines.push('\n--- Per-Package V8 Execution Coverage ---')
		lines.push(' Package                  Stmts     Branch    Funcs     Lines')
		for (const pkg of report.packageV8Coverage) {
			lines.push(
				` ${pkg.package.padEnd(24)} ${String(pkg.statements + '%').padEnd(9)} ${String(pkg.branches + '%').padEnd(9)} ${String(pkg.functions + '%').padEnd(9)} ${pkg.lines}%`
			)
		}
	}

	lines.push('\n--- Workspace Unit Test & Assertion Density ---')
	lines.push(` Unit Test Files:     ${report.suiteSummary.totalFiles}`)
	lines.push(` Active Test Cases:   ${report.suiteSummary.totalTestCases} (Skipped/Todo: ${report.suiteSummary.totalSkippedTests})`)
	lines.push(` Total Assertions:    ${report.suiteSummary.totalAssertions} (${report.suiteSummary.assertionsPerTest} expects/test)`)
	lines.push(` Zero-Assert Specs:   ${report.suiteSummary.zeroAssertionFiles.length}`)
	lines.push('')
	lines.push(' Area                         Files   Tests   Expects   Exp/Test   Zero-Assert')
	for (const area of report.suiteSummary.areas) {
		lines.push(
			` ${area.area.padEnd(28)} ${String(area.files).padEnd(7)} ${String(area.testCases).padEnd(7)} ${String(area.assertions).padEnd(9)} ${String(area.assertionsPerTest).padEnd(10)} ${area.zeroAssertionFiles}`
		)
	}

	lines.push('\n--- Toolkit Component Test & Execution Coverage ---')
	lines.push(` Total Components:             ${report.totalComponents}`)
	lines.push(` Substantively Tested:         ${report.testedCount}`)
	lines.push(` Missing Substantive Tests:    ${report.untestedCount}`)
	lines.push(` Component Coverage Rate:      ${report.componentCoveragePercent.toFixed(1)}%`)
	lines.push('')
	lines.push('   Component            Specs   Tests   Expects   Stmts     Branch    Lines')
	for (const item of report.details) {
		const status = item.tested ? '✔' : '✖'
		const stmts = item.v8 ? `${item.v8.statements}%` : 'N/A'
		const branches = item.v8 ? `${item.v8.branches}%` : 'N/A'
		const v8Lines = item.v8 ? `${item.v8.lines}%` : 'N/A'
		lines.push(
			` ${status} ${item.component.padEnd(20)} ${String(item.dedicatedFileCount).padEnd(7)} ${String(item.testCases).padEnd(7)} ${String(item.assertions).padEnd(9)} ${stmts.padEnd(9)} ${branches.padEnd(9)} ${v8Lines}`
		)
	}

	if (report.suiteSummary.zeroAssertionFiles.length > 0) {
		lines.push(`\n⚠ Files with 0 test cases or 0 assertions (${report.suiteSummary.zeroAssertionFiles.length}):`)
		for (const file of report.suiteSummary.zeroAssertionFiles) {
			lines.push(`  - ${file}`)
		}
	}

	lines.push('\n============================================================================')
	if (report.untestedCount > 0) {
		lines.push(`Components requiring substantive unit tests (${report.untestedCount}):`)
		lines.push(`  ${report.untested.join(', ')}`)
	} else {
		lines.push('✔ All Katlux UI components have substantive unit test & assertion coverage!')
	}
	lines.push('============================================================================\n')

	return lines.join('\n')
}

function main() {
	const rootDir = process.cwd()
	const isJson = process.argv.includes('--json')
	const runV8 = process.argv.includes('--v8') || process.argv.includes('--run-coverage')
	const failOnEmpty = process.argv.includes('--fail-on-empty')
	const parseNumArg = (prefix) => {
		const arg = process.argv.find(a => a.startsWith(prefix))
		if (!arg) return 0
		const val = parseFloat(arg.slice(prefix.length))
		return Number.isFinite(val) ? val : 0
	}
	const minThreshold = parseNumArg('--fail-under=')
	const metricThresholds = {
		statements: parseNumArg('--fail-under-statements='),
		branches: parseNumArg('--fail-under-branches='),
		functions: parseNumArg('--fail-under-functions='),
		lines: parseNumArg('--fail-under-lines=')
	}
	const minAssertions = Math.trunc(parseNumArg('--min-assertions='))

	let v8RunFailed = false
	if (runV8) {
		// Remove any previous summary so a failed coverage run cannot be evaluated against stale data
		rmSync(resolve(rootDir, 'coverage/coverage-summary.json'), { force: true })
		try {
			execSync('npm run test:coverage', {
				cwd: rootDir,
				stdio: isJson ? 'ignore' : 'inherit'
			})
		} catch {
			v8RunFailed = true
		}
	}

	const report = runCoverageAudit({ rootDir })
	if (isJson) {
		console.log(JSON.stringify(report, null, 2))
	} else {
		console.log(formatTextReport(report))
	}

	const evaluation = evaluateAuditThresholds(report, {
		minThreshold,
		metricThresholds,
		minAssertions,
		failOnEmpty,
		v8RunFailed
	})

	if (!evaluation.ok) {
		for (const failure of evaluation.failures) {
			console.error(`✖ ${failure}`)
		}
		process.exit(1)
	}
}

const isEntrypoint = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isEntrypoint) {
	main()
}
