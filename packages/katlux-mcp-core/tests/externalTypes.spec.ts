import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const { existsSyncSpy, readFileSyncSpy } = vi.hoisted(() => ({
	existsSyncSpy: vi.fn(),
	readFileSyncSpy: vi.fn()
}))

vi.mock('node:fs', async (importOriginal) => {
	const actual = await importOriginal<typeof import('node:fs')>()
	return {
		...actual,
		existsSync: (...args: Parameters<typeof actual.existsSync>) => {
			existsSyncSpy(...args)
			return actual.existsSync(...args)
		},
		readFileSync: (...args: Parameters<typeof actual.readFileSync>) => {
			readFileSyncSpy(...args)
			return actual.readFileSync(...args)
		}
	}
})

import { resolveExternalTypeDeclaration } from '../src/introspection/scanner/externalTypes.js'

describe('resolveExternalTypeDeclaration security & confinement', () => {
	let tempRoot: string

	beforeEach(() => {
		tempRoot = mkdtempSync(join(tmpdir(), 'katlux-ext-types-'))
		existsSyncSpy.mockClear()
		readFileSyncSpy.mockClear()
	})

	afterEach(() => {
		rmSync(tempRoot, { recursive: true, force: true })
	})

	it('blocks UNC, device, absolute, drive-letter, null-byte, and traversal specifiers before any fs call', () => {

		const unsafeSpecifiers = [
			'//attacker/share/pkg',
			'\\\\attacker\\share\\pkg',
			'/\\attacker/share/pkg',
			'\\/attacker/share/pkg',
			'\\\\?\\C:\\Windows\\System32\\pkg',
			'\\\\.\\pipe\\malicious',
			'//?/C:/Windows/System32/pkg',
			'//./pipe/malicious',
			'/etc/passwd',
			'\\Windows\\System32',
			'C:\\temp\\pkg',
			'C:/temp/pkg',
			'pkg\0evil',
			'../../outside-pkg',
			'foo/../../outside-pkg',
			''
		]

		for (const spec of unsafeSpecifiers) {
			const result = resolveExternalTypeDeclaration(tempRoot, spec, 'MyType')
			expect(result).toBeNull()
		}

		expect(existsSyncSpy).not.toHaveBeenCalled()
		expect(readFileSyncSpy).not.toHaveBeenCalled()
	})

	it('resolves valid external type declarations within workspace node_modules', () => {
		const pkgDir = join(tempRoot, 'node_modules', 'safe-pkg')
		mkdirSync(pkgDir, { recursive: true })
		writeFileSync(
			join(pkgDir, 'package.json'),
			JSON.stringify({ name: 'safe-pkg', types: 'index.d.ts' }),
			'utf-8'
		)
		writeFileSync(
			join(pkgDir, 'index.d.ts'),
			'export interface SafeConfig { enabled: boolean; }\n',
			'utf-8'
		)

		const result = resolveExternalTypeDeclaration(tempRoot, 'safe-pkg', 'SafeConfig')
		expect(result).not.toBeNull()
		expect(result?.packageName).toBe('safe-pkg')
		expect(result?.symbolName).toBe('SafeConfig')
	})
})
