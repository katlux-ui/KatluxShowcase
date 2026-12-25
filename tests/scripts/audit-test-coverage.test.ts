import { describe, it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
	stripStringsAndComments,
	analyzeTestFileContent,
	discoverUnitTestFiles,
	discoverToolkitComponents,
	aggregateV8Metrics,
	runCoverageAudit,
	evaluateAuditThresholds
} from '../../scripts/audit-test-coverage.mjs'

describe('audit-test-coverage', () => {
	it('strips comments and string literals without counting embedded expect/it tokens', () => {
		const source = `
			// it('fake', () => { expect(1).toBe(1) })
			/* expect(2).toBe(2) */
			describe('suite with expect(x)', () => {
				it("handles expect(true) inside string", () => {
					const msg = \`multiline
					expect(false)
					it('nested')\`
					expect(msg).toBeDefined()
				})
			})
		`
		const cleaned = stripStringsAndComments(source)
		expect(cleaned).not.toContain('fake')
		expect(cleaned).not.toContain('nested')

		const metrics = analyzeTestFileContent(source)
		expect(metrics.describeBlocks).toBe(1)
		expect(metrics.testCases).toBe(1)
		expect(metrics.skippedTests).toBe(0)
		expect(metrics.assertions).toBe(1)
		expect(metrics.assertionsPerTest).toBe(1)
	})

	it('counts active, skipped, it.each, and expect.soft assertions accurately', () => {
		const source = `
			describe('cases', () => {
				it.each([1, 2])('runs %s', (n) => {
					expect(n).toBeGreaterThan(0)
					expect.soft(n).toBeLessThan(10)
				})
				it.skip('skipped case', () => {
					expect(1).toBe(1)
				})
				test.todo('future case')
			})
		`
		const metrics = analyzeTestFileContent(source)
		expect(metrics.testCases).toBe(1)
		expect(metrics.skippedTests).toBe(2)
		expect(metrics.assertions).toBe(3)
		expect(metrics.assertionsPerTest).toBe(3)
	})

	it('discovers tests across tests/, packages/*/tests/, and apps/ while ignoring e2e/bdd/fixtures', () => {
		const root = mkdtempSync(join(tmpdir(), 'katlux-audit-'))
		try {
			mkdirSync(join(root, 'tests/toolkit'), { recursive: true })
			mkdirSync(join(root, 'tests/e2e'), { recursive: true })
			mkdirSync(join(root, 'tests/bdd'), { recursive: true })
			mkdirSync(join(root, 'tests/fixtures'), { recursive: true })
			mkdirSync(join(root, 'packages/katlux-toolkit/tests/runtime/components/KButton'), { recursive: true })
			mkdirSync(join(root, 'apps/showcase/tests'), { recursive: true })

			writeFileSync(join(root, 'tests/toolkit/KButton.unit.test.ts'), '')
			writeFileSync(join(root, 'tests/e2e/home.test.ts'), '')
			writeFileSync(join(root, 'tests/bdd/flow.test.ts'), '')
			writeFileSync(join(root, 'tests/fixtures/helper.test.ts'), '')
			writeFileSync(join(root, 'packages/katlux-toolkit/tests/runtime/components/KButton/KButton.spec.ts'), '')
			writeFileSync(join(root, 'apps/showcase/tests/api.spec.ts'), '')

			const files = discoverUnitTestFiles(root)
			expect(files).toEqual([
				'apps/showcase/tests/api.spec.ts',
				'packages/katlux-toolkit/tests/runtime/components/KButton/KButton.spec.ts',
				'tests/toolkit/KButton.unit.test.ts'
			])
		} finally {
			rmSync(root, { recursive: true, force: true })
		}
	})

	it('aggregates V8 metrics and flags empty or zero-assertion component specs', () => {
		const root = mkdtempSync(join(tmpdir(), 'katlux-audit-v8-'))
		try {
			mkdirSync(join(root, 'packages/katlux-toolkit/src/runtime/components/KButton'), { recursive: true })
			mkdirSync(join(root, 'packages/katlux-toolkit/src/runtime/components/KAlert'), { recursive: true })
			mkdirSync(join(root, 'packages/katlux-toolkit/tests/components/KButton'), { recursive: true })
			mkdirSync(join(root, 'tests/toolkit'), { recursive: true })
			mkdirSync(join(root, 'coverage'), { recursive: true })

			// KButton has a real spec with assertions in packages/katlux-toolkit/tests/
			writeFileSync(
				join(root, 'packages/katlux-toolkit/tests/components/KButton/KButton.spec.ts'),
				`it('renders', () => { expect(true).toBe(true); expect(1).toBe(1) })`
			)
			// KAlert has an empty spec with 0 assertions
			writeFileSync(
				join(root, 'tests/toolkit/KAlert.unit.test.ts'),
				`it('placeholder without assertions', () => {})`
			)

			writeFileSync(
				join(root, 'coverage/coverage-summary.json'),
				JSON.stringify({
					total: {
						statements: { total: 100, covered: 80, pct: 80 },
						branches: { total: 50, covered: 40, pct: 80 },
						functions: { total: 20, covered: 18, pct: 90 },
						lines: { total: 100, covered: 80, pct: 80 }
					},
					[join(root, 'packages/katlux-toolkit/src/runtime/components/KButton/KButton.logic.ts')]: {
						statements: { total: 10, covered: 9, pct: 90 },
						branches: { total: 4, covered: 3, pct: 75 },
						functions: { total: 2, covered: 2, pct: 100 },
						lines: { total: 10, covered: 9, pct: 90 }
					}
				})
			)

			expect(discoverToolkitComponents(root)).toEqual(['KAlert', 'KButton'])

			const report = runCoverageAudit({ rootDir: root })
			expect(report.totalComponents).toBe(2)
			expect(report.testedCount).toBe(1)
			expect(report.untested).toEqual(['KAlert'])

			const button = report.details.find(d => d.component === 'KButton')
			expect(button?.assertions).toBe(2)
			expect(button?.v8?.statements).toBe(90)

			const passCheck = evaluateAuditThresholds(report, { minThreshold: 75 })
			expect(passCheck.ok).toBe(true)

			const failThreshold = evaluateAuditThresholds(report, { minThreshold: 85 })
			expect(failThreshold.ok).toBe(false)
			expect(failThreshold.failures[0]).toContain('below minimum threshold')

			const passMetricThresholds = evaluateAuditThresholds(report, {
				metricThresholds: { statements: 80, branches: 75, functions: 80, lines: 80 }
			})
			expect(passMetricThresholds.ok).toBe(true)

			const failMetricThresholds = evaluateAuditThresholds(report, {
				metricThresholds: { statements: 85, branches: 75 }
			})
			expect(failMetricThresholds.ok).toBe(false)
			expect(failMetricThresholds.failures[0]).toContain('statements: 80% < 85%')

			const failV8Run = evaluateAuditThresholds(report, { v8RunFailed: true })
			expect(failV8Run.ok).toBe(false)
			expect(failV8Run.failures[0]).toContain('test:coverage')

			const failEmpty = evaluateAuditThresholds(report, { failOnEmpty: true })
			expect(failEmpty.ok).toBe(false)
			expect(failEmpty.failures.some(f => f.includes('KAlert'))).toBe(true)
		} finally {
			rmSync(root, { recursive: true, force: true })
		}
	})

	it('computes weighted V8 averages across multiple entries', () => {
		const agg = aggregateV8Metrics([
			{
				statements: { total: 10, covered: 10 },
				branches: { total: 10, covered: 5 },
				functions: { total: 2, covered: 2 },
				lines: { total: 10, covered: 10 }
			},
			{
				statements: { total: 30, covered: 10 },
				branches: { total: 10, covered: 5 },
				functions: { total: 8, covered: 4 },
				lines: { total: 30, covered: 10 }
			}
		])
		expect(agg).toEqual({
			statements: 50,
			branches: 50,
			functions: 60,
			lines: 50
		})
		expect(aggregateV8Metrics([])).toBeNull()
	})
})
