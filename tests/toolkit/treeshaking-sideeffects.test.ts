import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'vite'

describe('Toolkit and Presets sideEffects Configuration', () => {
	it('includes **/*.vue and **/*.css in packages/katlux-toolkit/package.json sideEffects', () => {
		const pkgPath = path.resolve(__dirname, '../../packages/katlux-toolkit/package.json')
		const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))

		expect(pkg.sideEffects).toBeDefined()
		expect(Array.isArray(pkg.sideEffects)).toBe(true)
		expect(pkg.sideEffects).toContain('**/*.vue')
		expect(pkg.sideEffects).toContain('**/*.css')
	})

	it('includes **/*.vue in modern and dark preset package.json sideEffects', () => {
		const modernPath = path.resolve(__dirname, '../../packages/katlux-preset-modern/package.json')
		const modernPkg = JSON.parse(fs.readFileSync(modernPath, 'utf-8'))
		expect(modernPkg.sideEffects).toContain('**/*.vue')
		expect(modernPkg.sideEffects).toContain('**/*.css')

		const darkPath = path.resolve(__dirname, '../../packages/katlux-preset-dark/package.json')
		const darkPkg = JSON.parse(fs.readFileSync(darkPath, 'utf-8'))
		expect(darkPkg.sideEffects).toContain('**/*.vue')
		expect(darkPkg.sideEffects).toContain('**/*.css')
	})

	it('verifies bundler tree-shaking eliminates unused exports', async () => {
		// Temporary fixture with used and unused exports
		const tempDir = path.resolve(__dirname, '../../node_modules/.temp-treeshake-test')
		fs.mkdirSync(tempDir, { recursive: true })

		const moduleFile = path.join(tempDir, 'sample-module.js')
		const entryFile = path.join(tempDir, 'entry.js')

		fs.writeFileSync(
			moduleFile,
			`
export function usedFn() { return 'used_active_symbol' }
export function unusedFn() { return 'unused_dead_code_marker' }
`
		)

		fs.writeFileSync(
			entryFile,
			`
import { usedFn } from './sample-module.js'
console.log(usedFn())
`
		)

		try {
			const result = await build({
				root: tempDir,
				logLevel: 'silent',
				build: {
					write: false,
					lib: {
						entry: entryFile,
						formats: ['es'],
						fileName: 'output'
					},
					rollupOptions: {
						treeshake: true
					}
				}
			})

			const output = Array.isArray(result) ? result[0] : result
			const chunk = (output as any).output?.[0]
			expect(chunk).toBeDefined()
			expect(chunk.code).toContain('used_active_symbol')
			expect(chunk.code).not.toContain('unused_dead_code_marker')
		} finally {
			fs.rmSync(tempDir, { recursive: true, force: true })
		}
	})
})
