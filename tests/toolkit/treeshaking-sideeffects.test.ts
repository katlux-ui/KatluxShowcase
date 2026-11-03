import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

describe('Toolkit sideEffects Configuration', () => {
	it('includes **/*.vue and **/*.css in packages/katlux-toolkit/package.json sideEffects', () => {
		const pkgPath = path.resolve(__dirname, '../../packages/katlux-toolkit/package.json')
		const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))

		expect(pkg.sideEffects).toBeDefined()
		expect(Array.isArray(pkg.sideEffects)).toBe(true)
		expect(pkg.sideEffects).toContain('**/*.vue')
		expect(pkg.sideEffects).toContain('**/*.css')
	})
})
