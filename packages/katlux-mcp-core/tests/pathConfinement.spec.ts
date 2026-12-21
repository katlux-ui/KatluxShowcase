import { describe, it, expect, vi } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, symlinkSync, realpathSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import {
	INITIAL_SERVER_ROOT,
	getPinnedServerRoot,
	pinServerRoot,
	setTestServerRoot,
	assertSafeWorkspace,
	assertInspectableRoot,
	toCanonical,
	isUncPath,
	hasNtfsAdsPath,
	assertNotNtfsAdsPath,
	isDescendantOf,
	isKatluxWorkspace,
	hasProjectSignals,
	isDenylistedPath,
	safeReadFile,
	fsSecurityHooks,
	SECRET_DENYLIST_PATTERNS
} from '../src/utils/pathConfinement.js'
import { WorkspaceFS, createWorkspaceFS } from '../src/utils/workspaceFs.js'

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
		it('rejects generic directories containing only an unrelated package.json and requires Vue/Nuxt/Katlux signals', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-test-ws-'))
			try {
				expect(isKatluxWorkspace(temp)).toBe(false)
				writeFileSync(join(temp, 'package.json'), '{}')
				expect(isKatluxWorkspace(temp)).toBe(false)

				writeFileSync(join(temp, 'package.json'), JSON.stringify({ dependencies: { express: '^4.0.0' } }))
				expect(isKatluxWorkspace(temp)).toBe(false)

				writeFileSync(join(temp, 'nuxt.config.ts'), 'export default {}')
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

		it('rejects ephemeral scratchpads inside os.tmpdir() unless pinned as test server root', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-safe-test-'))
			const prevRoot = getPinnedServerRoot()
			try {
				expect(() => assertSafeWorkspace(testDir)).toThrowError(/Security Error: Directory .* is outside the allowed project workspace/)
				setTestServerRoot(testDir)
				const res = assertSafeWorkspace(testDir)
				expect(res).toBe(resolve(testDir))
			} finally {
				setTestServerRoot(prevRoot)
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('rejects filesystem root with a security error', () => {
			expect(() => assertSafeWorkspace('/')).toThrowError(/Security Error: Root filesystem/)
			expect(() => assertSafeWorkspace('C:\\')).toThrowError(/Security Error: Root filesystem/)
			expect(() => assertSafeWorkspace('C:/')).toThrowError(/Security Error: Root filesystem/)
			expect(() => pinServerRoot('/')).toThrowError(/Security Error: Root filesystem/)
			expect(() => pinServerRoot('C:\\')).toThrowError(/Security Error: Root filesystem/)
			expect(() => createWorkspaceFS('/')).toThrowError(/Security Error: Root filesystem/)
			expect(() => createWorkspaceFS('C:\\')).toThrowError(/Security Error: Root filesystem/)
		})

		it('rejects user home directory as workspace root while allowing nested project subdirectories', () => {
			expect(() => assertSafeWorkspace(homedir())).toThrowError(/Security Error: User home directory/)
			expect(() => pinServerRoot(homedir())).toThrowError(/Security Error: User home directory/)
			expect(() => createWorkspaceFS(homedir())).toThrowError(/Security Error: User home directory/)
			expect(() => assertInspectableRoot(homedir())).toThrowError(/Security Error: User home directory/)

			// Adjacent positive: a project workspace nested under $HOME is allowed
			const projectCwd = process.cwd()
			expect(assertSafeWorkspace(projectCwd)).toBe(resolve(projectCwd))
			expect(new WorkspaceFS(projectCwd).resolvedRoot).toBe(resolve(projectCwd))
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

		it('pins INITIAL_SERVER_ROOT to the startup workspace and rejects external package.json directories', () => {
			expect(INITIAL_SERVER_ROOT).toBe(realpathSync(process.cwd()))
			expect(() => assertSafeWorkspace('/some/other/project/with/package.json')).toThrowError(
				/Security Error: Directory ".*" is outside the allowed project workspace/
			)
		})

		it('rejects existing external directories on disk even if they contain package.json and nuxt.config.ts', () => {
			const externalRepo = '/external/client/app'
			const existsSpy = vi.spyOn(fsSecurityHooks, 'existsSync').mockImplementation((p) => {
				return (
					p === externalRepo ||
					p === resolve(externalRepo, 'package.json') ||
					p === resolve(externalRepo, 'nuxt.config.ts')
				)
			})
			const realpathSpy = vi.spyOn(fsSecurityHooks, 'realpathSync').mockImplementation((p) => p)

			try {
				expect(() => assertSafeWorkspace(externalRepo)).toThrowError(
					/Security Error: Directory ".*" is outside the allowed project workspace/
				)
				expect(() => assertInspectableRoot(externalRepo)).toThrowError(
					/Security Error: Directory ".*" is outside the allowed project workspace/
				)
			} finally {
				existsSpy.mockRestore()
				realpathSpy.mockRestore()
			}
		})

		it('rejects symlink directories inside tmpdir pointing outside allowed boundaries', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-symlink-ws-'))
			const escapedLink = join(temp, 'escape-link')
			try {
				symlinkSync(homedir(), escapedLink)
				expect(() => assertSafeWorkspace(escapedLink)).toThrowError(
					/Security Error: Directory ".*" is outside the allowed project workspace/
				)
			} finally {
				rmSync(temp, { recursive: true, force: true })
			}
		})

		it('remains pinned to INITIAL_SERVER_ROOT even if process.cwd() shifts externally', () => {
			const cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue('/external/hijacked-cwd')
			try {
				expect(() => assertSafeWorkspace()).toThrowError(
					/Security Error: Directory ".*" is outside the allowed project workspace/
				)
				// Adjacent positive: explicit descendant of INITIAL_SERVER_ROOT is still accepted
				const subDir = resolve(INITIAL_SERVER_ROOT, 'packages/katlux-mcp')
				expect(assertSafeWorkspace(subDir)).toBe(subDir)
			} finally {
				cwdSpy.mockRestore()
			}
		})
	})

	describe('UNC path rejection without filesystem access (BUG-076)', () => {
		it('identifies UNC and mixed-slash network paths while allowing normal local paths', () => {
			expect(isUncPath('\\\\192.168.1.50\\share\\app')).toBe(true)
			expect(isUncPath('//192.168.1.50/share/app')).toBe(true)
			expect(isUncPath('\\\\?\\UNC\\server\\share')).toBe(true)
			expect(isUncPath('\\/192.168.1.50/share')).toBe(true)
			expect(isUncPath('/\\192.168.1.50\\share')).toBe(true)

			// Adjacent positive local paths
			expect(isUncPath('/home/user/project')).toBe(false)
			expect(isUncPath('C:\\Users\\dev\\project')).toBe(false)
			expect(isUncPath('packages/katlux-mcp')).toBe(false)
		})

		it('throws Security Error synchronously on UNC paths without invoking any filesystem checks', () => {
			const existsSpy = vi.spyOn(fsSecurityHooks, 'existsSync')
			const realpathSpy = vi.spyOn(fsSecurityHooks, 'realpathSync')
			const statSpy = vi.spyOn(fsSecurityHooks, 'statSync')
			const openSpy = vi.spyOn(fsSecurityHooks, 'openSync')
			const readSpy = vi.spyOn(fsSecurityHooks, 'readFileSync')

			const uncInputs = [
				'\\\\192.168.1.50\\share\\app',
				'//192.168.1.50/share/app',
				'\\\\attacker-ip\\share\\folder',
				'//attacker-ip/share/folder',
				'\\/attacker-ip/share',
				'/\\attacker-ip\\share'
			]

			try {
				for (const unc of uncInputs) {
					expect(() => assertSafeWorkspace(unc)).toThrowError(/Security Error: UNC paths are strictly forbidden/)
					expect(() => assertInspectableRoot(unc)).toThrowError(/Security Error: UNC paths are strictly forbidden/)
					expect(() => toCanonical(unc)).toThrowError(/Security Error: UNC paths are strictly forbidden/)
					expect(() => safeReadFile(unc, 'package.json')).toThrowError(
						/Security Error: UNC paths are strictly forbidden/
					)
					expect(() => safeReadFile(process.cwd(), unc)).toThrowError(
						/Security Error: UNC paths are strictly forbidden/
					)
				}

				expect(existsSpy).not.toHaveBeenCalled()
				expect(realpathSpy).not.toHaveBeenCalled()
				expect(statSpy).not.toHaveBeenCalled()
				expect(openSpy).not.toHaveBeenCalled()
				expect(readSpy).not.toHaveBeenCalled()
			} finally {
				existsSpy.mockRestore()
				realpathSpy.mockRestore()
				statSpy.mockRestore()
				openSpy.mockRestore()
				readSpy.mockRestore()
			}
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

		it('accepts non-Vue Node/TS repo in assertInspectableRoot while rejecting empty directory', () => {
			const nodeDir = mkdtempSync(join(tmpdir(), 'katlux-plain-node-'))
			const emptyDir = mkdtempSync(join(tmpdir(), 'katlux-empty-non-project-'))
			const prevRoot = getPinnedServerRoot()
			try {
				setTestServerRoot(nodeDir)
				writeFileSync(join(nodeDir, 'package.json'), JSON.stringify({ name: 'plain-node', dependencies: { express: '4' } }))
				expect(assertInspectableRoot(nodeDir)).toBe(resolve(nodeDir))
				setTestServerRoot(emptyDir)
				expect(() => assertInspectableRoot(emptyDir)).toThrowError(/Security Error: Directory .* is not a recognized software project/)
			} finally {
				setTestServerRoot(prevRoot)
				rmSync(nodeDir, { recursive: true, force: true })
				rmSync(emptyDir, { recursive: true, force: true })
			}
		})

		it('accepts temp project with nuxt.config.ts', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-vue-app-'))
			const prevRoot = getPinnedServerRoot()
			try {
				setTestServerRoot(testDir)
				writeFileSync(join(testDir, 'nuxt.config.ts'), 'export default {}')
				const res = assertInspectableRoot(testDir)
				expect(res).toBe(resolve(testDir))
			} finally {
				setTestServerRoot(prevRoot)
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
			expect(isDenylistedPath('C:\\Users\\dev\\project\\src\\index.ts')).toBe(false)
		})

		it('detects secret files even with Windows NTFS Alternate Data Stream suffixes (::$DATA)', () => {
			expect(isDenylistedPath('.npmrc::$DATA')).toBe(true)
			expect(isDenylistedPath('.npmrc::$data')).toBe(true)
			expect(isDenylistedPath('C:\\Users\\dev\\.npmrc::$DATA')).toBe(true)
			expect(isDenylistedPath('.env:$DATA')).toBe(true)
			expect(isDenylistedPath('.env.production:secret')).toBe(true)
			expect(isDenylistedPath('credentials.json:hidden:$DATA')).toBe(true)
			expect(isDenylistedPath('certs/server.key::$DATA')).toBe(true)
			expect(isDenylistedPath('sub/.ssh:$DATA/id_rsa')).toBe(true)

			expect(hasNtfsAdsPath('.npmrc::$DATA')).toBe(true)
			expect(hasNtfsAdsPath('notes.txt:stream')).toBe(true)
			expect(hasNtfsAdsPath('C:\\repo\\.npmrc::$DATA')).toBe(true)
			expect(hasNtfsAdsPath('C:\\repo\\src\\index.ts')).toBe(false)
			expect(hasNtfsAdsPath('src/index.ts')).toBe(false)
			expect(() => assertNotNtfsAdsPath('notes.txt::$DATA')).toThrowError(/Security Error: NTFS Alternate Data Stream/)
		})
	})

	describe('WorkspaceFS NTFS ADS & denylist enforcement', () => {
		it('blocks NTFS ADS paths and denylisted secret files across WorkspaceFS and safeReadFile without fs access', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-ads-ws-'))
			const prevRoot = getPinnedServerRoot()
			const openSpy = vi.spyOn(fsSecurityHooks, 'openSync')
			const readSpy = vi.spyOn(fsSecurityHooks, 'readFileSync')

			try {
				setTestServerRoot(temp)
				writeFileSync(join(temp, '.npmrc'), '//registry.npmjs.org/:_authToken=secret-token\n')
				writeFileSync(join(temp, 'allowed.txt'), 'safe workspace file\n')

				const fs = createWorkspaceFS(temp)
				expect(() => fs.readFile('.npmrc::$DATA')).toThrowError(/Security Error/)
				expect(() => fs.exists('.npmrc::$DATA')).toThrowError(/Security Error/)
				expect(() => fs.writeFile('allowed.txt::$DATA', 'payload')).toThrowError(/Security Error/)
				expect(() => fs.resolveConfined('allowed.txt:stream')).toThrowError(/Security Error/)
				expect(() => fs.readFile('.env')).toThrowError(/Security Error/)
				expect(() => safeReadFile(temp, '.npmrc::$DATA')).toThrowError(/Security Error: File "\.npmrc::\$DATA" is on the secret denylist/)
				expect(() => safeReadFile(temp, 'allowed.txt::$DATA')).toThrowError(/Security Error: NTFS Alternate Data Stream/)

				expect(openSpy).not.toHaveBeenCalled()
				expect(readSpy).not.toHaveBeenCalled()

				// Adjacent positive: normal workspace files remain accessible
				expect(fs.readFile('allowed.txt')).toBe('safe workspace file\n')
				expect(safeReadFile(temp, 'allowed.txt')).toBe('safe workspace file\n')
			} finally {
				openSpy.mockRestore()
				readSpy.mockRestore()
				setTestServerRoot(prevRoot)
				rmSync(temp, { recursive: true, force: true })
			}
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
				try {
					symlinkSync(join(outer, 'secret.txt'), join(project, 'symlink-escape.txt'))
				} catch (err: unknown) {
					if (process.platform === 'win32' && (err as NodeJS.ErrnoException)?.code === 'EPERM') {
						return
					}
					throw err
				}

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

		it('rejects symlinks inside workspace pointing to denylisted secret files via realTarget check (BUG-077)', () => {
			const temp = mkdtempSync(join(tmpdir(), 'katlux-symlink-denylist-'))
			const openSpy = vi.spyOn(fsSecurityHooks, 'openSync')
			const readSpy = vi.spyOn(fsSecurityHooks, 'readFileSync')

			try {
				writeFileSync(join(temp, '.env'), 'DATABASE_URL=postgres://user:pass@host/db')
				writeFileSync(join(temp, 'allowed.txt'), 'safe content')
				try {
					symlinkSync(join(temp, '.env'), join(temp, 'link-to-env'))
					symlinkSync(join(temp, 'allowed.txt'), join(temp, 'link-to-allowed.txt'))
				} catch (err: unknown) {
					if (process.platform === 'win32' && (err as NodeJS.ErrnoException)?.code === 'EPERM') {
						return
					}
					throw err
				}

				const openCallsBefore = openSpy.mock.calls.length
				const readCallsBefore = readSpy.mock.calls.length

				// Negative case: symlink to .env must throw Security Error before opening or reading
				expect(() => safeReadFile(temp, 'link-to-env')).toThrowError(
					/Security Error: File "link-to-env" resolves to a secret denylist path/
				)
				expect(openSpy.mock.calls.length).toBe(openCallsBefore)
				expect(readSpy.mock.calls.length).toBe(readCallsBefore)

				// Adjacent positive case: symlink to non-denylisted file inside workspace is readable
				expect(safeReadFile(temp, 'link-to-allowed.txt')).toBe('safe content')
			} finally {
				openSpy.mockRestore()
				readSpy.mockRestore()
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

		it('blocks direct node_modules paths and symlinks resolving into node_modules', () => {
			expect(isDenylistedPath('node_modules/pkg/index.js')).toBe(true)
			expect(isDenylistedPath('packages/app/node_modules/pkg/index.js')).toBe(true)

			const temp = mkdtempSync(join(tmpdir(), 'katlux-nm-'))
			try {
				mkdirSync(join(temp, 'node_modules/secret-pkg'), { recursive: true })
				writeFileSync(join(temp, 'node_modules/secret-pkg/index.js'), 'export const x = 1\n')
				writeFileSync(join(temp, 'src.ts'), 'export const ok = 1\n')
				symlinkSync(join(temp, 'node_modules/secret-pkg/index.js'), join(temp, 'alias.js'))

				expect(() => safeReadFile(temp, 'node_modules/secret-pkg/index.js')).toThrow(/Security Error/)
				expect(() => safeReadFile(temp, 'alias.js')).toThrow(/Security Error/)
				const wfs = new WorkspaceFS(temp, { trustedRoot: true })
				expect(() => wfs.readFile('node_modules/secret-pkg/index.js', 'utf-8')).toThrow(/Security Error/)
				expect(() => wfs.readFile('alias.js', 'utf-8')).toThrow(/Security Error/)
				expect(safeReadFile(temp, 'src.ts')).toBe('export const ok = 1\n')
			} finally {
				rmSync(temp, { recursive: true, force: true })
			}
		})
	})
})
