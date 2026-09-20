import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync } from 'fs'
import { resolve } from 'path'
import { tmpdir } from 'os'
import { createPreset } from '../../bin/create-preset.mjs'

describe('create-preset CLI (@katlux/toolkit)', () => {
	let testDir: string

	beforeEach(() => {
		testDir = resolve(tmpdir(), `katlux-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
		mkdirSync(testDir, { recursive: true })
	})

	afterEach(() => {
		if (existsSync(testDir)) {
			rmSync(testDir, { recursive: true, force: true })
		}
	})

	it('throws an error if preset name is missing or invalid', () => {
		expect(() => createPreset({ name: '', cwd: testDir })).toThrow('Preset name is required.')
		expect(() => createPreset({ name: 'Invalid Name With Spaces', cwd: testDir })).toThrow(
			'Preset name must be kebab-case'
		)
		expect(() => createPreset({ name: 'Upper_Case', cwd: testDir })).toThrow(
			'Preset name must be kebab-case'
		)
	})

	it('creates a minimal preset directory with assets/ and empty components/ folder', () => {
		const result = createPreset({
			name: 'cyber-brand',
			cwd: testDir,
		})

		expect(result.presetName).toBe('cyber-brand')
		expect(result.basePreset).toBeNull()
		expect(result.hasAppDir).toBe(false)
		expect(existsSync(result.targetDir)).toBe(true)
		expect(existsSync(result.assetsDir)).toBe(true)
		expect(existsSync(result.componentsDir)).toBe(true)
		expect(existsSync(result.cssVarsFile)).toBe(true)

		// Verify components directory is completely empty (scaffolding only)
		expect(readdirSync(result.componentsDir).length).toBe(0)

		const content = readFileSync(result.cssVarsFile, 'utf-8')
		expect(content).toContain('[data-preset~="cyber-brand"]')
		expect(content).toContain('In Katlux, any preset can be token-only.')
		// Verify comprehensive token categories exist in comments
		expect(content).toContain('--primary-500')
		expect(content).toContain('--accent-500')
		expect(content).toContain('--neutral-500')
		expect(content).toContain('--success-color')
		expect(content).toContain('--font-family')
		expect(content).toContain('--border-radius-md')
		expect(content).toContain('--button-bg-primary')
		expect(content).toContain('--input-bg')
		expect(content).toContain('--table-border-color')
		expect(content).toContain('--layout-header-height')
	})

	it('creates preset in app/presets/ when app/ directory exists', () => {
		mkdirSync(resolve(testDir, 'app'), { recursive: true })

		const result = createPreset({
			name: 'neon-theme',
			cwd: testDir,
		})

		expect(result.hasAppDir).toBe(true)
		expect(result.targetDir).toBe(resolve(testDir, 'app', 'presets', 'neon-theme'))
		expect(existsSync(result.componentsDir)).toBe(true)
		expect(existsSync(result.cssVarsFile)).toBe(true)

		const content = readFileSync(result.cssVarsFile, 'utf-8')
		expect(content).toContain('[data-preset~="neon-theme"]')
	})

	it('creates an empty components directory and never copies files from base preset', () => {
		// Mock a base preset existing in the project with a component
		const baseDir = resolve(testDir, 'presets', 'modern', 'components', 'KButton')
		mkdirSync(baseDir, { recursive: true })

		const result = createPreset({
			name: 'cyber-brand',
			base: 'modern',
			cwd: testDir,
		})

		expect(result.basePreset).toBe('modern')
		expect(existsSync(result.componentsDir)).toBe(true)
		// Ensure NO components or files were copied from base
		expect(readdirSync(result.componentsDir).length).toBe(0)
	})

	it('throws an error if target preset directory already exists', () => {
		createPreset({
			name: 'my-brand',
			cwd: testDir,
		})

		expect(() =>
			createPreset({
				name: 'my-brand',
				cwd: testDir,
			})
		).toThrow('Directory already exists')
	})
})
