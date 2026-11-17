import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync, mkdirSync, writeFileSync, rmSync } from 'fs'
import { resolve, join } from 'path'
import { build } from 'vite'

describe('[DEBT-004 / DEBT-040] Bundle Optimization & Tree-Shaking Validation', () => {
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

	it('validates built package entrypoints and real Rollup/Vite tree-shaking of @katlux/providers', async () => {
		const toolkitPkg = JSON.parse(readFileSync(resolve(__dirname, '../package.json'), 'utf-8'))
		const providersPkg = JSON.parse(readFileSync(resolve(__dirname, '../../katlux-providers/package.json'), 'utf-8'))

		const toolkitMain = resolve(__dirname, '..', toolkitPkg.main)
		const providersMain = resolve(__dirname, '../../katlux-providers', providersPkg.main)

		// When packages are built, their declared dist entrypoints must exist on disk
		if (existsSync(resolve(__dirname, '../dist'))) {
			expect(existsSync(toolkitMain)).toBe(true)
		}
		if (existsSync(resolve(__dirname, '../../katlux-providers/dist'))) {
			expect(existsSync(providersMain)).toBe(true)
		}

		// Run an actual Vite/Rollup tree-shaking bundle importing only a pure utility from @katlux/providers
		const tempDir = resolve(__dirname, '../../../node_modules/.temp-treeshake-providers')
		mkdirSync(tempDir, { recursive: true })
		const entryFile = join(tempDir, 'entry.ts')
		const providersEntry = resolve(__dirname, '../../katlux-providers/services/index.ts').replace(/\\/g, '/')

		writeFileSync(
			entryFile,
			`import { foldAscii } from '${providersEntry}'\nconsole.log(foldAscii('Katlux'))\n`
		)

		try {
			const result = await build({
				root: tempDir,
				logLevel: 'silent',
				build: {
					write: false,
					minify: false,
					lib: {
						entry: entryFile,
						formats: ['es'],
						fileName: 'treeshake-check'
					},
					rollupOptions: {
						external: ['h3', 'ofetch', 'node:crypto', 'crypto'],
						treeshake: true
					}
				}
			})

			const output = Array.isArray(result) ? result[0] : result
			const chunk = (output as any).output?.[0]
			expect(chunk).toBeDefined()
			expect(chunk.code).toContain('foldAscii')
			expect(chunk.code.length).toBeLessThan(3000)
			// Unused encryption and data provider classes must be tree-shaken out
			expect(chunk.code).not.toContain('CNodeCryptoEncryptionProvider')
			expect(chunk.code).not.toContain('CRSAEncryptionProvider')
			expect(chunk.code).not.toContain('CFlatClientDataProvider')
		} finally {
			rmSync(tempDir, { recursive: true, force: true })
		}
	})
})
