import { describe, it, expect, afterEach } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
	clearWorkspaceIndexCache,
	handleInspectProject,
	setTestServerRoot
} from '../src/index.js'
import {
	analyzeTestFile,
	compileCucumberPattern,
	extractFeatureFacts,
	extractStepDefinitions,
	extractTestBlocks,
	getOrSyncWorkspaceIndex,
	isInspectableSourceFile
} from '../src/introspection/index.js'
import { handleWorkflowInspect } from '../../katlux-mcp-workflow/src/index.js'

function git(dir: string, args: string[]): string {
	return execFileSync('git', args, { cwd: dir, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

describe('TASK-073: Test Suite & BDD .feature / Step-Definition Indexing, Graph & Failure Localization', () => {
	const tempDirs: string[] = []

	function createTempWorkspace(prefix = 'katlux-task073-'): string {
		const dir = mkdtempSync(join(tmpdir(), prefix))
		setTestServerRoot(dir)
		tempDirs.push(dir)
		return dir
	}

	afterEach(() => {
		setTestServerRoot(process.cwd())
		clearWorkspaceIndexCache()
		for (const dir of tempDirs) {
			if (existsSync(dir)) {
				rmSync(dir, { recursive: true, force: true })
			}
		}
		tempDirs.length = 0
	})

	it('classifies unit, e2e, .feature, and *.steps.* files and extracts accurate [Lstart-Lend] ranges', () => {
		expect(isInspectableSourceFile('components/KDatatable.spec.ts')).toMatchObject({ inspectable: true, kind: 'test' })
		expect(isInspectableSourceFile('e2e/checkout.spec.ts')).toMatchObject({ inspectable: true, kind: 'test' })
		expect(isInspectableSourceFile('tests/bdd/features/sorting.feature')).toMatchObject({ inspectable: true, kind: 'test' })
		expect(isInspectableSourceFile('tests/bdd/steps/sorting.steps.ts')).toMatchObject({ inspectable: true, kind: 'test' })

		const specCode = [
			"import { describe, it, expect } from 'vitest'",
			"import { sortRows } from './KDatatable.logic'",
			'',
			"describe('KDatatable sorting', () => {",
			"  it('sorts rows ascending', () => {",
			'    expect(sortRows([2, 1])).toEqual([1, 2])',
			'  })',
			'',
			"  it.skip('sorts rows descending', () => {",
			'    expect(sortRows([1, 2])).toEqual([2, 1])',
			'  })',
			'})'
		].join('\n')

		const blocks = extractTestBlocks(specCode)
		expect(blocks).toHaveLength(1)
		expect(blocks[0]).toMatchObject({
			kind: 'describe',
			title: 'KDatatable sorting',
			lineStart: 4,
			lineEnd: 12
		})
		expect(blocks[0].children).toHaveLength(2)
		expect(blocks[0].children![0]).toMatchObject({
			kind: 'it',
			title: 'sorts rows ascending',
			lineStart: 5,
			lineEnd: 7,
			parentTitle: 'KDatatable sorting'
		})
		expect(blocks[0].children![1]).toMatchObject({
			kind: 'it',
			title: 'sorts rows descending',
			modifier: 'skip',
			lineStart: 9,
			lineEnd: 11
		})

		const featureCode = [
			'@datatable',
			'Feature: Datatable sorting',
			'',
			'  Background:',
			'    Given the user navigates to "/components/datatable"',
			'',
			'  @positive',
			'  Scenario: Sort column ascending',
			'    Given a datatable with 10 rows',
			'    When the user clicks sort on column "Name"',
			'    And the user waits 2 seconds',
			'    Then rows are ordered ascending by "Name"'
		].join('\n')

		const feature = extractFeatureFacts(featureCode)
		expect(feature).toBeDefined()
		expect(feature!.title).toBe('Datatable sorting')
		expect(feature!.tags).toEqual(['@datatable'])
		expect(feature!.lineStart).toBe(2)
		expect(feature!.lineEnd).toBe(12)
		expect(feature!.scenarios).toHaveLength(2)
		expect(feature!.scenarios[0]).toMatchObject({ kind: 'background', lineStart: 4, lineEnd: 5 })
		expect(feature!.scenarios[1]).toMatchObject({
			kind: 'scenario',
			title: 'Sort column ascending',
			tags: ['@positive'],
			lineStart: 8,
			lineEnd: 12
		})
		expect(feature!.scenarios[1].steps[2]).toMatchObject({
			keyword: 'And',
			resolvedKeyword: 'When',
			text: 'the user waits 2 seconds',
			line: 11
		})

		const stepsCode = [
			"import { createBdd } from 'playwright-bdd'",
			'const { Given, When, Then } = createBdd()',
			'',
			"Given('the user navigates to {string}', async ({ page }, url: string) => {",
			'  await page.goto(url)',
			'})',
			'',
			"Given('a datatable with {int} rows', async ({ page }, count: number) => {",
			"  await page.locator('.KDatatable').waitFor()",
			'})',
			'',
			'When(/^the user clicks sort on column "([^"]+)"$/, async ({ page }, col: string) => {',
			'  await page.getByText(col).click()',
			'})'
		].join('\n')

		const defs = extractStepDefinitions(stepsCode)
		expect(defs).toHaveLength(3)
		expect(defs[0]).toMatchObject({
			keyword: 'Given',
			pattern: 'the user navigates to {string}',
			isRegex: false,
			parameters: ['url: string'],
			lineStart: 4,
			lineEnd: 6
		})
		expect(defs[1]).toMatchObject({
			keyword: 'Given',
			pattern: 'a datatable with {int} rows',
			referencedComponents: ['KDatatable'],
			lineStart: 8,
			lineEnd: 10
		})
		expect(defs[2]).toMatchObject({
			keyword: 'When',
			pattern: '^the user clicks sort on column "([^"]+)"$',
			isRegex: true,
			lineStart: 12,
			lineEnd: 14
		})

		const compiled = compileCucumberPattern('a datatable with {int} rows and label {string}')
		expect(compiled.test('a datatable with 10 rows and label "Users"')).toBe(true)
		expect(compiled.test('a datatable with abc rows and label "Users"')).toBe(false)

		const analyzed = analyzeTestFile('e2e/checkout.spec.ts', "import { test } from '@playwright/test'\ntest('checkout', async ({ page }) => { await page.goto('/checkout') })")
		expect(analyzed.testKind).toBe('e2e')
		expect(analyzed.runner).toBe('playwright')
		expect(analyzed.visitedRoutes).toContain('/checkout')
	})

	it('links Scenario <-> Step Definition <-> Source in ProjectGraph, flags unmatched BDD steps, and updates on warm sync', async () => {
		const dir = createTempWorkspace()
		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({
				name: 'bdd-app',
				dependencies: { vue: '^3.5.0', nuxt: '^3.15.0' },
				devDependencies: { vitest: '^3.0.0', 'playwright-bdd': '^8.0.0', '@playwright/test': '^1.50.0' }
			})
		)
		writeFileSync(join(dir, 'nuxt.config.ts'), 'export default {}')
		mkdirSync(join(dir, 'components'), { recursive: true })
		mkdirSync(join(dir, 'pages'), { recursive: true })
		mkdirSync(join(dir, 'tests/bdd/features'), { recursive: true })
		mkdirSync(join(dir, 'tests/bdd/steps'), { recursive: true })

		writeFileSync(
			join(dir, 'components/OrdersTable.vue'),
			'<script setup lang="ts">\ndefineProps<{ rows: unknown[] }>()\n</script>\n<template><table></table></template>'
		)
		writeFileSync(
			join(dir, 'pages/orders.vue'),
			'<template><OrdersTable :rows="[]" /></template>'
		)
		writeFileSync(
			join(dir, 'components/OrdersTable.spec.ts'),
			[
				"import { describe, it, expect } from 'vitest'",
				"import { mount } from '@vue/test-utils'",
				"import OrdersTable from './OrdersTable.vue'",
				"describe('OrdersTable', () => {",
				"  it('renders table', () => { expect(mount(OrdersTable)).toBeTruthy() })",
				'})'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'tests/bdd/features/orders-sorting.feature'),
			[
				'@orders @positive',
				'Feature: Orders sorting',
				'',
				'  Scenario: Sort orders ascending',
				'    Given the user visits "/orders"',
				'    When the user sorts column "Total"',
				'    Then rows are ordered ascending by "Total"'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'tests/bdd/steps/orders.steps.ts'),
			[
				"import { createBdd } from 'playwright-bdd'",
				'const { Given, When } = createBdd()',
				"Given('the user visits {string}', async ({ page }, url: string) => {",
				"  await page.goto('/orders')",
				'})',
				"When('the user sorts column {string}', async ({ page }, col: string) => {",
				'  await page.getByText(col).click()',
				'})'
			].join('\n')
		)

		const index = await getOrSyncWorkspaceIndex(dir)
		expect(index.testSummary).toBeDefined()
		expect(index.testSummary!.detectedRunners).toContain('vitest')
		expect(index.testSummary!.detectedRunners).toContain('playwright-bdd')
		expect(index.testSummary!.unmatchedBddSteps).toHaveLength(1)
		expect(index.testSummary!.unmatchedBddSteps[0]).toMatchObject({
			featureFile: 'tests/bdd/features/orders-sorting.feature',
			scenarioTitle: 'Sort orders ascending',
			keyword: 'Then',
			text: 'rows are ordered ascending by "Total"',
			line: 7
		})

		// Verify Scenario -> Step Definition -> Route edges in ProjectGraph
		const scenarioNode = index.graph.getNode('tests/bdd/features/orders-sorting.feature#scenario:4')
		expect(scenarioNode).toBeDefined()
		expect(scenarioNode!.uses.has('tests/bdd/steps/orders.steps.ts#step:3')).toBe(true)
		expect(scenarioNode!.uses.has('tests/bdd/steps/orders.steps.ts#step:6')).toBe(true)
		const featureNode = index.graph.getNode('tests/bdd/features/orders-sorting.feature')
		expect(featureNode!.uses.has('pages/orders.vue')).toBe(true)

		// scope: 'tests' queries: unmatched-steps, steps:<kw>, bdd, symbol target
		const unmatchedRes = await handleInspectProject({ scope: 'tests', target: 'unmatched-steps', cwd: dir })
		expect(unmatchedRes.content[0].text).toContain('tests/bdd/features/orders-sorting.feature:7')
		expect(unmatchedRes.content[0].text).toContain('[UNMATCHED STEP: no step definition found]')

		const stepsRes = await handleInspectProject({ scope: 'tests', target: 'steps:sorts', cwd: dir })
		expect(stepsRes.content[0].text).toContain('tests/bdd/steps/orders.steps.ts [L6-L8]')
		expect(stepsRes.content[0].text).toContain('the user sorts column {string}')

		const bddRes = await handleInspectProject({ scope: 'tests', target: 'bdd', cwd: dir })
		expect(bddRes.content[0].text).toContain('Scenario: Sort orders ascending')
		expect(bddRes.content[0].text).toContain('tests/bdd/steps/orders.steps.ts [L3-L5]')
		expect(bddRes.content[0].text).toContain('[UNMATCHED STEP: no step definition found]')

		const ordersTestsRes = await handleInspectProject({ scope: 'tests', target: 'OrdersTable', cwd: dir })
		expect(ordersTestsRes.content[0].text).toContain('components/OrdersTable.spec.ts (unit, vitest)')
		expect(ordersTestsRes.content[0].text).toContain('L4-L6 describe("OrdersTable")')

		// Warm sync: implement the missing Then step and verify unmatched steps drop to 0
		writeFileSync(
			join(dir, 'tests/bdd/steps/orders.steps.ts'),
			[
				"import { createBdd } from 'playwright-bdd'",
				'const { Given, When, Then } = createBdd()',
				"Given('the user visits {string}', async ({ page }, url: string) => {",
				"  await page.goto('/orders')",
				'})',
				"When('the user sorts column {string}', async ({ page }, col: string) => {",
				'  await page.getByText(col).click()',
				'})',
				"Then('rows are ordered ascending by {string}', async ({ page }, col: string) => {",
				'  await page.getByText(col).isVisible()',
				'})'
			].join('\n')
		)
		const resynced = await getOrSyncWorkspaceIndex(dir)
		expect(resynced.testSummary!.unmatchedBddSteps).toHaveLength(0)

		const cleanUnmatchedRes = await handleInspectProject({ scope: 'tests', target: 'unmatched-steps', cwd: dir })
		expect(cleanUnmatchedRes.content[0].text).toContain('0 unmatched BDD steps')
	})

	it('enforces slice isolation while surfacing Related Tests with [Lstart-Lend] blocks, BDD steps, and 0-test modified warnings', async () => {
		const dir = createTempWorkspace()
		git(dir, ['init', '-b', 'main'])
		git(dir, ['config', 'user.email', 'dev@example.com'])
		git(dir, ['config', 'user.name', 'Dev'])

		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({
				name: 'slice-test-app',
				dependencies: { vue: '^3.5.0', nuxt: '^3.15.0' },
				devDependencies: { vitest: '^3.0.0', 'playwright-bdd': '^8.0.0' }
			})
		)
		writeFileSync(join(dir, 'nuxt.config.ts'), 'export default {}')
		mkdirSync(join(dir, 'composables'), { recursive: true })
		mkdirSync(join(dir, 'tests/bdd/features'), { recursive: true })
		mkdirSync(join(dir, 'tests/bdd/steps'), { recursive: true })

		writeFileSync(
			join(dir, 'composables/usePricing.ts'),
			'export function calculateDiscount(amount: number): number {\n  return amount * 0.1\n}\n'
		)
		writeFileSync(
			join(dir, 'composables/useBilling.ts'),
			'export function computeInvoiceTax(amount: number): number {\n  return amount * 0.2\n}\n'
		)
		writeFileSync(
			join(dir, 'composables/usePricing.spec.ts'),
			[
				"import { describe, it, expect } from 'vitest'",
				"import { calculateDiscount } from './usePricing'",
				"import { CFlatClientDataProvider } from '@katlux/providers'",
				'const fixtureProvider = new CFlatClientDataProvider({ name: "FixtureOnlyProvider", primaryKey: "id", data: [] })',
				"const fixtureTag = '<FixtureOnlyWidget />'",
				"describe('calculateDiscount', () => {",
				"  it('computes 10% discount', () => {",
				'    expect(calculateDiscount(100)).toBe(10)',
				'  })',
				'})'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'tests/bdd/features/pricing.feature'),
			[
				'Feature: Pricing',
				'  Scenario: Apply discount',
				'    Given pricing calculator is initialized',
				'    Then discount is 10'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'tests/bdd/steps/pricing.steps.ts'),
			[
				"import { createBdd } from 'playwright-bdd'",
				"import { calculateDiscount } from '../../../composables/usePricing'",
				'const { Given, Then } = createBdd()',
				"Given('pricing calculator is initialized', async () => {",
				'  calculateDiscount(10)',
				'})',
				"Then('discount is {int}', async () => {})"
			].join('\n')
		)

		git(dir, ['add', '.'])
		git(dir, ['commit', '-m', 'init'])

		// Modify untested composable useBilling.ts in working tree
		writeFileSync(
			join(dir, 'composables/useBilling.ts'),
			'export function computeInvoiceTax(amount: number, rate = 0.25): number {\n  return amount * rate\n}\n'
		)

		const pricingSlice = await handleInspectProject({ scope: 'slice', target: 'usePricing', cwd: dir })
		const pricingText = pricingSlice.content[0].text
		expect(pricingText).toContain('Related Tests:')
		expect(pricingText).toContain('composables/usePricing.spec.ts (unit, vitest)')
		expect(pricingText).toContain('L6-L10 describe("calculateDiscount")')
		expect(pricingText).toContain('tests/bdd/features/pricing.feature (bdd, playwright-bdd)')
		expect(pricingText).toContain('Scenario: Apply discount')
		expect(pricingText).toContain('tests/bdd/steps/pricing.steps.ts [L4-L6]')
		expect(pricingText).not.toContain('FixtureOnlyProvider')
		expect(pricingText).not.toContain('FixtureOnlyWidget')

		// Untested modified symbol warning in slice + scope: 'tests' target: 'untested'
		const billingSlice = await handleInspectProject({ scope: 'slice', target: 'useBilling', cwd: dir })
		expect(billingSlice.content[0].text).toContain('Related Tests:')
		expect(billingSlice.content[0].text).toContain('[0 linked tests] modified function computeInvoiceTax')

		const untestedRes = await handleInspectProject({ scope: 'tests', target: 'untested', cwd: dir })
		expect(untestedRes.content[0].text).toContain('composables/useBilling.ts')
		expect(untestedRes.content[0].text).toContain('[MODIFIED IN WORKING TREE: computeInvoiceTax]')
		expect(untestedRes.content[0].text).not.toContain('composables/usePricing.ts')
	})

	it('correlates passive Vitest, Playwright JSON, and JUnit XML reports with TASK-071 modified source symbols', async () => {
		const dir = createTempWorkspace()
		git(dir, ['init', '-b', 'main'])
		git(dir, ['config', 'user.email', 'dev@example.com'])
		git(dir, ['config', 'user.name', 'Dev'])

		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({
				name: 'report-app',
				dependencies: { vue: '^3.5.0' },
				devDependencies: { vitest: '^3.0.0', '@playwright/test': '^1.50.0' }
			})
		)
		mkdirSync(join(dir, 'src'), { recursive: true })
		mkdirSync(join(dir, 'tests'), { recursive: true })
		mkdirSync(join(dir, 'test-results'), { recursive: true })

		writeFileSync(
			join(dir, 'src/discount.ts'),
			'export function applyCoupon(total: number): number {\n  return total - 10\n}\n'
		)
		writeFileSync(
			join(dir, 'tests/discount.spec.ts'),
			[
				"import { describe, it, expect } from 'vitest'",
				"import { applyCoupon } from '../src/discount'",
				"describe('applyCoupon', () => {",
				"  it('subtracts fixed coupon amount', () => {",
				'    expect(applyCoupon(50)).toBe(40)',
				'  })',
				'})'
			].join('\n')
		)
		writeFileSync(
			join(dir, 'tests/checkout.e2e.spec.ts'),
			[
				"import { test, expect } from '@playwright/test'",
				"test('checkout shows discounted total', async ({ page }) => {",
				"  await page.goto('/checkout')",
				'})'
			].join('\n')
		)

		git(dir, ['add', '.'])
		git(dir, ['commit', '-m', 'init'])

		// Introduce breaking change in working tree (TASK-071 semantic diff)
		writeFileSync(
			join(dir, 'src/discount.ts'),
			'export function applyCoupon(total: number, minSpend: number): number {\n  return total < minSpend ? total : total - 10\n}\n'
		)

		// Write fixture Vitest JSON report
		writeFileSync(
			join(dir, '.vitest-results.json'),
			JSON.stringify({
				testResults: [
					{
						name: join(dir, 'tests/discount.spec.ts'),
						status: 'failed',
						assertionResults: [
							{
								fullName: 'applyCoupon > subtracts fixed coupon amount',
								title: 'subtracts fixed coupon amount',
								status: 'failed',
								location: { line: 5, column: 5 },
								failureMessages: ['AssertionError: expected NaN to be 40']
							}
						]
					}
				]
			})
		)

		// Write fixture Playwright JSON report
		writeFileSync(
			join(dir, 'test-results/playwright.json'),
			JSON.stringify({
				suites: [
					{
						title: 'tests/checkout.e2e.spec.ts',
						file: 'tests/checkout.e2e.spec.ts',
						specs: [
							{
								title: 'checkout shows discounted total',
								ok: false,
								line: 2,
								tests: [
									{
										status: 'unexpected',
										results: [
											{
												status: 'failed',
												error: { message: 'Error: Timed out waiting for discounted total' }
											}
										]
									}
								]
							}
						]
					}
				]
			})
		)

		// Write fixture JUnit XML report
		writeFileSync(
			join(dir, 'junit.xml'),
			[
				'<testsuite name="unit" tests="1" failures="1">',
				'  <testcase classname="tests/discount.spec.ts" name="subtracts fixed coupon amount" file="tests/discount.spec.ts" line="5">',
				'    <failure message="Expected 40 but received NaN" />',
				'  </testcase>',
				'</testsuite>'
			].join('\n')
		)

		const failingRes = await handleInspectProject({ scope: 'tests', target: 'failing', cwd: dir })
		const text = failingRes.content[0].text
		expect(text).toContain('tests/discount.spec.ts:5')
		expect(text).toContain('[L4-L6] it("subtracts fixed coupon amount")')
		expect(text).toContain('exercises: src/discount.ts')
		expect(text).toContain('src/discount.ts -> function applyCoupon [L1-L3] (signature) [imported by failing test]')
		expect(text).toContain('tests/checkout.e2e.spec.ts:2')
		expect(text).toContain('[L2-L4] test("checkout shows discounted total")')

		// Negative security check: path traversal on explicit report path is rejected by pathConfinement
		const traversalRes = await handleInspectProject({ scope: 'tests', target: 'failing:../../etc/passwd', cwd: dir })
		expect(traversalRes.isError).toBe(true)
		expect(traversalRes.content[0].text).toContain('Security Error')

		// JSON format check for scope: 'tests'
		const jsonRes = await handleInspectProject({ scope: 'tests', target: 'applyCoupon', format: 'json', cwd: dir })
		const parsedJson = JSON.parse(jsonRes.content[0].text)
		expect(parsedJson.totalFiles).toBe(1)
		expect(parsedJson.tests[0].filePath).toBe('tests/discount.spec.ts')
	})

	it('exposes testSummary on IWorkspaceIndex for @katlux/mcp-workflow doctor without re-parsing files', async () => {
		const dir = createTempWorkspace()
		writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'wf-bdd', devDependencies: { 'playwright-bdd': '^8.0.0' } }))
		mkdirSync(join(dir, 'todo/tasks'), { recursive: true })
		mkdirSync(join(dir, 'todo/archive'), { recursive: true })
		mkdirSync(join(dir, 'src'), { recursive: true })
		mkdirSync(join(dir, 'tests/bdd/features'), { recursive: true })

		writeFileSync(join(dir, 'src/untestedService.ts'), 'export function runSync() { return true }\n')
		writeFileSync(join(dir, 'tests/unit.spec.ts'), "import { describe, it } from 'vitest'\ndescribe('x', () => { it('ok', () => {}) })\n")
		writeFileSync(
			join(dir, 'tests/bdd/features/sync.feature'),
			'Feature: Sync\n  Scenario: Run sync\n    Given a missing step definition\n'
		)
		writeFileSync(
			join(dir, 'todo/tasks/TASK-001-sync.md'),
			'# TASK-001: Sync\n\n- **Priority:** High\n- **Created:** 2026-11-16\n- **Status:** [ ] TODO\n\n## Problem Statement\nNeed tests.\n\n## Implementation Scope\nCover `src/untestedService.ts`.\n\n## Acceptance Criteria\n- [ ] Tested\n'
		)
		writeFileSync(
			join(dir, 'todo/INDEX.md'),
			'# Index\n\n| ID | Status | Milestone | Package | Title | Spec File |\n| :--- | :--- | :--- | :--- | :--- | :--- |\n| `[TASK-001]` | `[ ] TODO` | - | - | Sync | [TASK-001](tasks/TASK-001-sync.md) |\n'
		)

		const doctorRes = await handleWorkflowInspect(
			{ cwd: dir, action: 'doctor' },
			dir,
			{
				cwd: dir,
				activePlugins: [],
				getWorkspaceIndex: (root) => getOrSyncWorkspaceIndex(root || dir),
				clearWorkspaceIndexCache
			}
		)

		const doctorText = doctorRes.content[0].text
		expect(doctorText).toContain('UNMATCHED_BDD_STEP')
		expect(doctorText).toContain('tests/bdd/features/sync.feature:3')
		expect(doctorText).toContain('UNTESTED_TASK_FILE')
		expect(doctorText).toContain('src/untestedService.ts')
	})
})
