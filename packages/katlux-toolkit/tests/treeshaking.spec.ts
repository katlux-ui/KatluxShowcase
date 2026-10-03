import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { resolve } from 'path'

describe('[DEBT-004] Bundle Optimization & Tree-Shaking Validation', () => {
	it('confirms @katlux/toolkit declares sideEffects isolating stylesheets', () => {
		const pkgPath = resolve(__dirname, '../package.json')
		const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'))

		expect(pkg.sideEffects).toBeDefined()
		expect(Array.isArray(pkg.sideEffects)).toBe(true)
		expect(pkg.sideEffects).toContain('**/*.css')
		expect(pkg.sideEffects).toContain('**/*.scss')
	})

	it('confirms @katlux/providers declares sideEffects: false for pure logic tree-shaking', () => {
		const pkgPath = resolve(__dirname, '../../katlux-providers/package.json')
		const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'))

		expect(pkg.sideEffects).toBe(false)
	})

	it('confirms preset and block packages isolate stylesheets in sideEffects', () => {
		const packages = [
			'katlux-preset-modern',
			'katlux-preset-dark',
			'katlux-block-ecommerce',
			'katlux-block-charts'
		]

		for (const pkgName of packages) {
			const pkgPath = resolve(__dirname, `../../${pkgName}/package.json`)
			const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'))
			expect(pkg.sideEffects).toBeDefined()
			expect(Array.isArray(pkg.sideEffects)).toBe(true)
			expect(pkg.sideEffects).toContain('**/*.css')
			expect(pkg.sideEffects).toContain('**/*.scss')
		}
	})

	it('validates bundle analysis report generation artifact', () => {
		const reportPath = resolve(__dirname, '../../../bundle-report.html')
		expect(existsSync(reportPath)).toBe(true)
	})
})
