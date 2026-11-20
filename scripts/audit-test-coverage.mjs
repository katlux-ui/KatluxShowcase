#!/usr/bin/env node
/**
 * scripts/audit-test-coverage.mjs
 * Inspects packages/katlux-toolkit/src/runtime/components/ and outputs coverage
 * metrics comparing components against existing test specs in tests/toolkit/.
 *
 * Usage:
 *   node scripts/audit-test-coverage.mjs
 *   node scripts/audit-test-coverage.mjs --v8
 *   node scripts/audit-test-coverage.mjs --json
 *   node scripts/audit-test-coverage.mjs --fail-under=100
 */

import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { resolve } from 'node:path'

const ROOT_DIR = process.cwd()
const COMPONENTS_DIR = resolve(ROOT_DIR, 'packages/katlux-toolkit/src/runtime/components')
const TESTS_DIR = resolve(ROOT_DIR, 'tests/toolkit')
const COVERAGE_SUMMARY_PATH = resolve(ROOT_DIR, 'coverage/coverage-summary.json')

const isJson = process.argv.includes('--json')
const runV8 = process.argv.includes('--v8') || process.argv.includes('--run-coverage')
const failUnderArg = process.argv.find(arg => arg.startsWith('--fail-under='))
const minThreshold = failUnderArg ? parseFloat(failUnderArg.split('=')[1]) : 0

if (runV8) {
	try {
		execSync('npm run test:coverage', {
			cwd: ROOT_DIR,
			stdio: isJson ? 'ignore' : 'inherit'
		})
	} catch {
		// Coverage report file may still be written even if thresholds fail
	}
}

let v8Summary = null
if (existsSync(COVERAGE_SUMMARY_PATH)) {
	try {
		const rawSummary = JSON.parse(readFileSync(COVERAGE_SUMMARY_PATH, 'utf-8'))
		if (rawSummary?.total) {
			v8Summary = {
				statements: rawSummary.total.statements?.pct ?? null,
				branches: rawSummary.total.branches?.pct ?? null,
				functions: rawSummary.total.functions?.pct ?? null,
				lines: rawSummary.total.lines?.pct ?? null
			}
		}
	} catch {
		v8Summary = null
	}
}

// 1. Discover all components
const componentDirs = readdirSync(COMPONENTS_DIR).filter(name => {
	const fullPath = resolve(COMPONENTS_DIR, name)
	return statSync(fullPath).isDirectory() && (name.startsWith('K') || name.startsWith('MultiTabs'))
}).sort()

// 2. Discover all toolkit test files
const testFiles = readdirSync(TESTS_DIR).filter(file => {
	return file.endsWith('.test.ts') || file.endsWith('.spec.ts')
})

// Read test file contents to detect component references/imports
const testFileContents = new Map()
for (const file of testFiles) {
	try {
		testFileContents.set(file, readFileSync(resolve(TESTS_DIR, file), 'utf-8'))
	} catch {
		testFileContents.set(file, '')
	}
}

// 3. Map components to dedicated isolated tests
const coverageReport = []
let testedCount = 0

for (const comp of componentDirs) {
	const baseName = comp.startsWith('K') ? comp.slice(1) : comp
	const dedicatedFiles = []
	const secondaryFiles = []

	for (const file of testFiles) {
		const lowerFile = file.toLowerCase()
		const lowerComp = comp.toLowerCase()
		const lowerBase = baseName.toLowerCase()

		// Dedicated test file match: starts with KAlert., Alert., etc.
		const isDedicated = lowerFile.startsWith(lowerComp + '.') ||
			lowerFile.startsWith(lowerBase + '.') ||
			lowerFile.startsWith(lowerComp + '-')

		const content = testFileContents.get(file) || ''
		const isImported = content.includes(`/components/${comp}/`) ||
			content.includes(`/${comp}.global.vue`) ||
			content.includes(`/${comp}.vue`) ||
			content.includes(`use${comp}Logic`)

		if (isDedicated) {
			dedicatedFiles.push(file)
		} else if (isImported) {
			secondaryFiles.push(file)
		}
	}

	const hasDedicatedTest = dedicatedFiles.length > 0
	if (hasDedicatedTest) {
		testedCount++
	}

	coverageReport.push({
		component: comp,
		tested: hasDedicatedTest,
		dedicatedFiles,
		secondaryFiles
	})
}

const totalComponents = componentDirs.length
const specPresencePercent = totalComponents > 0 ? (testedCount / totalComponents) * 100 : 0
const untested = coverageReport.filter(c => !c.tested).map(c => c.component)
const tested = coverageReport.filter(c => c.tested).map(c => c.component)

if (isJson) {
	console.log(JSON.stringify({
		v8Coverage: v8Summary,
		totalComponents,
		testedCount,
		untestedCount: untested.length,
		specPresencePercent: Math.round(specPresencePercent * 10) / 10,
		tested,
		untested,
		details: coverageReport
	}, null, 2))
} else {
	console.log('\n============================================================')
	console.log('       Katlux UI Toolkit — Component Test Coverage Audit')
	console.log('============================================================\n')

	if (v8Summary) {
		console.log('--- V8 Execution Coverage Summary (vitest --coverage) ---')
		console.log(` Statements: ${v8Summary.statements}%`)
		console.log(` Branches:   ${v8Summary.branches}%`)
		console.log(` Functions:  ${v8Summary.functions}%`)
		console.log(` Lines:      ${v8Summary.lines}%`)
	} else {
		console.log('(No coverage/coverage-summary.json found. Run `npm run test:coverage` or pass `--v8` for real V8 metrics.)')
	}

	console.log('\n--- Component Spec Presence ---')
	console.log(`Total Components:             ${totalComponents}`)
	console.log(`Components with Unit Tests:   ${testedCount}`)
	console.log(`Components Missing Unit Test: ${untested.length}`)
	console.log(`Component Spec Presence:      ${specPresencePercent.toFixed(1)}%`)
	console.log('')

	console.log('--- Component Unit Test Status ---')
	for (const item of coverageReport) {
		const status = item.tested ? '✔' : '✖'
		const files = item.dedicatedFiles.length > 0
			? `(${item.dedicatedFiles.join(', ')})`
			: item.secondaryFiles.length > 0
				? `(No isolated unit test; referenced in ${item.secondaryFiles.slice(0, 2).join(', ')})`
				: '(No test spec)'
		console.log(` ${status} ${item.component.padEnd(20)} ${files}`)
	}

	console.log('\n============================================================')
	if (untested.length > 0) {
		console.log(`Components requiring isolated unit tests (${untested.length}):`)
		console.log(`  ${untested.join(', ')}`)
	} else {
		console.log('✔ All Katlux UI components have isolated unit test coverage!')
	}
	console.log('============================================================\n')
}

if (minThreshold > 0) {
	if (!v8Summary) {
		console.error(`✖ Cannot evaluate --fail-under=${minThreshold}%: coverage/coverage-summary.json not found. Run with --v8 or \`npm run test:coverage\` first.`)
		process.exit(1)
	}

	const failingMetrics = Object.entries(v8Summary)
		.filter(([, pct]) => pct === null || pct < minThreshold)
		.map(([metric, pct]) => `${metric}: ${pct ?? 'N/A'}%`)

	if (failingMetrics.length > 0) {
		console.error(`✖ V8 execution coverage is below minimum threshold of ${minThreshold}% (${failingMetrics.join(', ')})`)
		process.exit(1)
	}
}
