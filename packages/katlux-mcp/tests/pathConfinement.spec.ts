import { describe, it, expect } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	assertSafeWorkspace,
	isDescendantOf,
	isKatluxWorkspace
} from '../src/utils/pathConfinement.js'

describe('pathConfinement utility', () => {
	describe('isDescendantOf', () => {
		it('returns true when candidate is equal to parent', () => {
			expect(isDescendantOf('/home/user/project', '/home/user/project')).toBe(true)
		})

		it('returns true when candidate is a nested subdirectory', () => {
			expect(isDescendantOf('/home/user/project', '/home/user/project/presets/cyber')).toBe(true)
			expect(isDescendantOf('/home/user/project', '/home/user/project/a/b/c/d')).toBe(true)
		})

		it('returns false when candidate is a prefix collision sibling', () => {
			// Prefix matching bug prevention: /home/user/project-evil is NOT inside /home/user/project
			expect(isDescendantOf('/home/user/project', '/home/user/project-evil')).toBe(false)
			expect(isDescendantOf('/home/user/project', '/home/user/project2')).toBe(false)
		})

		it('returns false when candidate attempts directory traversal', () => {
			expect(isDescendantOf('/home/user/project', '/home/user/project/../other')).toBe(false)
			expect(isDescendantOf('/home/user/project', '/etc')).toBe(false)
			expect(isDescendantOf('/home/user/project', '/bin')).toBe(false)
			expect(isDescendantOf('/home/user/project', '/')).toBe(false)
		})
	})

	describe('isKatluxWorkspace', () => {
		it('identifies directories containing package.json or nuxt configs', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-test-ws-'))
			try {
				expect(isKatluxWorkspace(temp)).toBe(false)
				writeFileSync(join(temp, 'package.json'), '{}')
				expect(isKatluxWorkspace(temp)).toBe(true)
			} finally {
				rmSync(temp, { recursive: true, force: true })
			}
		})
	})

	describe('assertSafeWorkspace', () => {
		it('accepts the default active workspace (process.cwd())', () => {
			const res = assertSafeWorkspace()
			expect(res).toBe(resolve(process.cwd()))
		})

		it('accepts relative subdirectories within the active workspace', () => {
			const subDir = resolve(process.cwd(), 'packages/katlux-mcp')
			const res = assertSafeWorkspace(subDir)
			expect(res).toBe(subDir)
		})

		it('accepts ephemeral scratchpads inside os.tmpdir()', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-safe-test-'))
			try {
				const res = assertSafeWorkspace(testDir)
				expect(res).toBe(resolve(testDir))
			} finally {
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('rejects filesystem root with a security error', () => {
			expect(() => assertSafeWorkspace('/')).toThrowError(/Security Error: Root filesystem/)
		})

		it('rejects system paths outside the workspace without hardcoding folder names', () => {
			expect(() => assertSafeWorkspace('/etc')).toThrowError(/Security Error/)
			expect(() => assertSafeWorkspace('/bin')).toThrowError(/Security Error/)
			expect(() => assertSafeWorkspace('/usr')).toThrowError(/Security Error/)
			expect(() => assertSafeWorkspace('/var')).toThrowError(/Security Error/)
		})

		it('rejects path traversal attempts escaping the project root', () => {
			const escaped = resolve(process.cwd(), '../../../../../../etc')
			expect(() => assertSafeWorkspace(escaped)).toThrowError(/Security Error/)
		})
	})
})
