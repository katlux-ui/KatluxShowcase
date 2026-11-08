#!/usr/bin/env node
/**
 * scripts/audit-test-coverage.mjs
 * Inspects packages/katlux-toolkit/src/runtime/components/ and outputs coverage
 * metrics comparing components against existing test specs in tests/toolkit/.
 *
 * Usage:
 *   node scripts/audit-test-coverage.mjs
 *   node scripts/audit-test-coverage.mjs --json
 *   node scripts/audit-test-coverage.mjs --fail-under=100
 */

import { readdirSync, statSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT_DIR = process.cwd()
const COMPONENTS_DIR = resolve(ROOT_DIR, 'packages/katlux-toolkit/src/runtime/components')
const TESTS_DIR = resolve(ROOT_DIR, 'tests/toolkit')

const isJson = process.argv.includes('--json')
const failUnderArg = process.argv.find(arg => arg.startsWith('--fail-under='))
const minThreshold = failUnderArg ? parseFloat(failUnderArg.split('=')[1]) : 0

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
const coveragePercent = totalComponents > 0 ? (testedCount / totalComponents) * 100 : 0
const untested = coverageReport.filter(c => !c.tested).map(c => c.component)
const tested = coverageReport.filter(c => c.tested).map(c => c.component)

if (isJson) {
	console.log(JSON.stringify({
		totalComponents,
		testedCount,
		untestedCount: untested.length,
		coveragePercent: Math.round(coveragePercent * 10) / 10,
		tested,
		untested,
		details: coverageReport
	}, null, 2))
} else {
	console.log('\n============================================================')
	console.log('       Katlux UI Toolkit — Component Test Coverage Audit')
	console.log('============================================================\n')
	console.log(`Total Components:             ${totalComponents}`)
	console.log(`Components with Unit Tests:   ${testedCount}`)
	console.log(`Components Missing Unit Test: ${untested.length}`)
	console.log(`Unit Test Coverage Ratio:     ${coveragePercent.toFixed(1)}%\n`)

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

if (minThreshold > 0 && coveragePercent < minThreshold) {
	console.error(`✖ Test coverage (${coveragePercent.toFixed(1)}%) is below minimum threshold of ${minThreshold}%`)
	process.exit(1)
}
