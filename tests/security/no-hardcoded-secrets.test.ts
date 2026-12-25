import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'

const REPO_ROOT = resolve(__dirname, '../..')
const PACKAGES_DIR = join(REPO_ROOT, 'packages')

const SCANNABLE_EXTENSIONS = new Set([
	'.ts',
	'.mts',
	'.cts',
	'.js',
	'.mjs',
	'.cjs',
	'.vue',
	'.json',
	'.map'
])

const SKIP_DIRS = new Set(['node_modules', '.git', 'tests', 'fixtures', '__tests__'])

const FORBIDDEN_LITERALS = [
	'katlux-client-secret-passphrase-32ch',
	'katlux-demo-aes-256-secret-passphrase',
	'katlux-demo-hmac-blind-index-key-32ch',
	'legacy-db-passphrase-32chars!',
	'machine-generated-secret-key'
]

const FORBIDDEN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
	{
		label: 'private key block',
		regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----(?:\\n|\r?\n)[A-Za-z0-9+/=]{32,}/
	},
	{
		label: 'AWS access key id',
		regex: /\bAKIA[0-9A-Z]{16}\b/
	},
	{
		label: 'GitHub personal access token',
		regex: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/
	}
]

function collectFiles(rootDir: string, skipTests = true): string[] {
	if (!existsSync(rootDir)) return []
	const files: string[] = []
	const entries = readdirSync(rootDir)
	for (const entry of entries) {
		if (skipTests && SKIP_DIRS.has(entry)) continue
		if (!skipTests && (entry === 'node_modules' || entry === '.git')) continue
		const fullPath = join(rootDir, entry)
		const stat = statSync(fullPath)
		if (stat.isDirectory()) {
			files.push(...collectFiles(fullPath, skipTests))
		} else if (SCANNABLE_EXTENSIONS.has(extname(entry))) {
			files.push(fullPath)
		}
	}
	return files
}

function scanFilesForSecrets(files: string[]): string[] {
	const findings: string[] = []
	for (const filePath of files) {
		const content = readFileSync(filePath, 'utf8')
		const relPath = filePath.slice(REPO_ROOT.length + 1)
		for (const literal of FORBIDDEN_LITERALS) {
			if (content.includes(literal)) {
				findings.push(`${relPath}: contains forbidden literal "${literal}"`)
			}
		}
		for (const { label, regex } of FORBIDDEN_PATTERNS) {
			if (regex.test(content)) {
				findings.push(`${relPath}: matches forbidden secret pattern (${label})`)
			}
		}
	}
	return findings
}

function listPackageDirs(): string[] {
	if (!existsSync(PACKAGES_DIR)) return []
	return readdirSync(PACKAGES_DIR)
		.map(name => join(PACKAGES_DIR, name))
		.filter(fullPath => statSync(fullPath).isDirectory())
}

describe('Packages hardcoded secret scan (source and built dist/)', () => {
	it('contains no hardcoded demo passphrases or secret credentials in package source files', () => {
		const sourceDirs = ['src', 'services', 'bin']
		const files = listPackageDirs().flatMap(pkgDir =>
			sourceDirs.flatMap(sub => collectFiles(join(pkgDir, sub), true))
		)

		expect(files.length).toBeGreaterThan(0)
		expect(scanFilesForSecrets(files)).toEqual([])
	})

	it('contains no hardcoded demo passphrases or secret credentials in built dist/ artifacts', () => {
		const distFiles = listPackageDirs().flatMap(pkgDir =>
			collectFiles(join(pkgDir, 'dist'), false)
		)

		expect(distFiles.length, 'Expected built package dist/ artifacts to be present before scanning').toBeGreaterThan(0)
		expect(scanFilesForSecrets(distFiles)).toEqual([])
	})

	it('contains no hardcoded demo passphrases or secret credentials in showcase server code', () => {
		const showcaseServerDir = join(REPO_ROOT, 'apps', 'showcase', 'server')
		const files = collectFiles(showcaseServerDir, true)

		expect(files.length).toBeGreaterThan(0)
		expect(scanFilesForSecrets(files)).toEqual([])
	})
})
