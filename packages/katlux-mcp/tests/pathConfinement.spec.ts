import { describe, it, expect, vi } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, symlinkSync } from 'node:fs'
import * as fs from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import {
	assertSafeWorkspace,
	assertInspectableRoot,
	isDescendantOf,
	isKatluxWorkspace,
	hasProjectSignals,
	isDenylistedPath,
	safeReadFile,
	fsSecurityHooks,
	SECRET_DENYLIST_PATTERNS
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

	describe('hasProjectSignals', () => {
		it('detects nuxt.config.ts/js/mjs at root', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-signal-'))
			try {
				expect(hasProjectSignals(temp)).toBe(false)
				writeFileSync(join(temp, 'nuxt.config.ts'), 'export default {}')
				expect(hasProjectSignals(temp)).toBe(true)
			} finally {
				rmSync(temp, { recursive: true, force: true })
			}
		})

		it('detects Vue or Nuxt or Katlux dependencies in package.json', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-signal-'))
			try {
				writeFileSync(join(temp, 'package.json'), JSON.stringify({ dependencies: { express: '^4.0.0' } }))
				expect(hasProjectSignals(temp)).toBe(false)

				writeFileSync(join(temp, 'package.json'), JSON.stringify({ dependencies: { vue: '^3.5.0' } }))
				expect(hasProjectSignals(temp)).toBe(true)

				writeFileSync(join(temp, 'package.json'), JSON.stringify({ devDependencies: { '@katlux/toolkit': '^0.1.0' } }))
				expect(hasProjectSignals(temp)).toBe(true)

				writeFileSync(join(temp, 'package.json'), JSON.stringify({ devDependencies: { 'vue-tsc': '^2.0.0' } }))
				expect(hasProjectSignals(temp)).toBe(true)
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

	describe('assertInspectableRoot (stricter inspection root)', () => {
		it('accepts active KatluxShowcase workspace root', () => {
			const res = assertInspectableRoot(process.cwd())
			expect(res).toBe(resolve(process.cwd()))
		})

		it('rejects filesystem root', () => {
			expect(() => assertInspectableRoot('/')).toThrowError(/Security Error: Root filesystem/)
		})

		it('rejects user home directory itself', () => {
			expect(() => assertInspectableRoot(homedir())).toThrowError(/Security Error: User home directory/)
		})

		it('rejects directory with non-Vue/Nuxt package.json', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-non-vue-'))
			try {
				writeFileSync(join(testDir, 'package.json'), JSON.stringify({ name: 'plain-node', dependencies: { express: '4' } }))
				expect(() => assertInspectableRoot(testDir)).toThrowError(/Security Error: Directory .* is not a recognized Vue\/Nuxt\/Katlux project/)
			} finally {
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('accepts temp project with nuxt.config.ts', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-vue-app-'))
			try {
				writeFileSync(join(testDir, 'nuxt.config.ts'), 'export default {}')
				const res = assertInspectableRoot(testDir)
				expect(res).toBe(resolve(testDir))
			} finally {
				rmSync(testDir, { recursive: true, force: true })
			}
		})
	})

	describe('isDenylistedPath & SECRET_DENYLIST_PATTERNS', () => {
		it('verifies non-overridable secret denylist pattern count', () => {
			expect(SECRET_DENYLIST_PATTERNS.length).toBeGreaterThanOrEqual(15)
		})

		it('identifies environment secret files (.env, .env.local, .env.example)', () => {
			expect(isDenylistedPath('.env')).toBe(true)
			expect(isDenylistedPath('.env.local')).toBe(true)
			expect(isDenylistedPath('.env.production')).toBe(true)
			expect(isDenylistedPath('.env.example')).toBe(true)
			expect(isDenylistedPath('config/.env')).toBe(true)
			expect(isDenylistedPath('/project/.env/subfile')).toBe(true)
		})

		it('identifies keys, certs, and keystores', () => {
			expect(isDenylistedPath('server.key')).toBe(true)
			expect(isDenylistedPath('cert.pem')).toBe(true)
			expect(isDenylistedPath('app.p12')).toBe(true)
			expect(isDenylistedPath('cert.pfx')).toBe(true)
			expect(isDenylistedPath('app.keystore')).toBe(true)
			expect(isDenylistedPath('keystore.jks')).toBe(true)
			expect(isDenylistedPath('id_rsa')).toBe(true)
			expect(isDenylistedPath('id_rsa.pub')).toBe(true)
			expect(isDenylistedPath('id_ed25519')).toBe(true)
		})

		it('identifies credentials, service-account, and RC files', () => {
			expect(isDenylistedPath('credentials.json')).toBe(true)
			expect(isDenylistedPath('credentials.prod.json')).toBe(true)
			expect(isDenylistedPath('service-account.json')).toBe(true)
			expect(isDenylistedPath('service-account-key.json')).toBe(true)
			expect(isDenylistedPath('secrets.yaml')).toBe(true)
			expect(isDenylistedPath('secrets.json')).toBe(true)
			expect(isDenylistedPath('.npmrc')).toBe(true)
			expect(isDenylistedPath('.netrc')).toBe(true)
		})

		it('identifies database binaries and SQL dumps', () => {
			expect(isDenylistedPath('data.sqlite')).toBe(true)
			expect(isDenylistedPath('db.sqlite3')).toBe(true)
			expect(isDenylistedPath('app.db')).toBe(true)
			expect(isDenylistedPath('backup.dump')).toBe(true)
			expect(isDenylistedPath('old.bak')).toBe(true)
			expect(isDenylistedPath('users_dump.sql')).toBe(true)
			expect(isDenylistedPath('dump_2026.sql')).toBe(true)
		})

		it('allows standard application source code and schema files', () => {
			expect(isDenylistedPath('src/index.ts')).toBe(false)
			expect(isDenylistedPath('pages/index.vue')).toBe(false)
			expect(isDenylistedPath('package.json')).toBe(false)
			expect(isDenylistedPath('schema.sql')).toBe(false)
			expect(isDenylistedPath('migrations.sql')).toBe(false)
		})
	})

	describe('safeReadFile', () => {
		it('reads a valid project file', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-safe-read-'))
			try {
				writeFileSync(join(temp, 'hello.txt'), 'Hello Katlux!')
				const content = safeReadFile(temp, 'hello.txt')
				expect(content).toBe('Hello Katlux!')
			} finally {
				rmSync(temp, { recursive: true, force: true })
			}
		})

		it('returns null for non-existent file', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-safe-read-'))
			try {
				expect(safeReadFile(temp, 'does-not-exist.txt')).toBeNull()
			} finally {
				rmSync(temp, { recursive: true, force: true })
			}
		})

		it('rejects a symlink pointing outside the workspace root', () => {
			const outer = mkdtempSync(join(tmpdir(), 'katlux-outer-'))
			const project = mkdtempSync(join(tmpdir(), 'katlux-project-'))
			try {
				writeFileSync(join(outer, 'secret.txt'), 'SUPER SECRET')
				symlinkSync(join(outer, 'secret.txt'), join(project, 'symlink-escape.txt'))

				expect(() => safeReadFile(project, 'symlink-escape.txt')).toThrowError(
					/Security Error: Path "symlink-escape.txt" resolves outside root/
				)
			} finally {
				rmSync(outer, { recursive: true, force: true })
				rmSync(project, { recursive: true, force: true })
			}
		})

		it('never opens or reads denylisted files (spies on fs read and open calls)', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-denylist-read-'))
			const readSpy = vi.spyOn(fsSecurityHooks, 'readFileSync')
			const openSpy = vi.spyOn(fsSecurityHooks, 'openSync')

			try {
				writeFileSync(join(temp, '.env'), 'SECRET_API_KEY=12345')
				writeFileSync(join(temp, 'credentials.json'), '{"key":"secret"}')

				const readCallsBefore = readSpy.mock.calls.length
				const openCallsBefore = openSpy.mock.calls.length

				expect(() => safeReadFile(temp, '.env')).toThrowError(/Security Error: File ".env" is on the secret denylist/)
				expect(() => safeReadFile(temp, 'credentials.json')).toThrowError(/Security Error: File "credentials.json" is on the secret denylist/)

				// Ensure 0 fs read or open calls were made for the denylisted files!
				expect(readSpy.mock.calls.length).toBe(readCallsBefore)
				expect(openSpy.mock.calls.length).toBe(openCallsBefore)
			} finally {
				readSpy.mockRestore()
				openSpy.mockRestore()
				rmSync(temp, { recursive: true, force: true })
			}
		})

		it('skips oversized files without reading full buffer', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-oversize-'))
			try {
				// 600 KB file
				const largeContent = 'X'.repeat(600 * 1024)
				writeFileSync(join(temp, 'large.txt'), largeContent)

				const res = safeReadFile(temp, 'large.txt', { maxSize: 512 * 1024 })
				expect(res).toBeNull()
			} finally {
				rmSync(temp, { recursive: true, force: true })
			}
		})

		it('skips binary files containing NUL byte in first 8 KB', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-binary-'))
			try {
				const binBuf = Buffer.from([0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x00, 0x57, 0x6f, 0x72, 0x6c, 0x64])
				writeFileSync(join(temp, 'binary.bin'), binBuf)

				const res = safeReadFile(temp, 'binary.bin')
				expect(res).toBeNull()
			} finally {
				rmSync(temp, { recursive: true, force: true })
			}
		})
	})
})
