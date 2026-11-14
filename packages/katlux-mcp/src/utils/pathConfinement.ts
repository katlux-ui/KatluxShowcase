import { resolve, relative, isAbsolute, basename } from 'node:path'
import { existsSync, realpathSync, readFileSync, statSync, openSync, readSync, closeSync, readdirSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'

/**
 * Options for safeReadFile.
 */
export interface ISafeReadOptions {
	/** Maximum file size in bytes to read. Default is 512 KB (524,288 bytes). */
	maxSize?: number
	/** Encoding to use when reading the file. Default is 'utf-8'. */
	encoding?: BufferEncoding
}

/**
 * Non-overridable secret denylist patterns.
 * Never opened or read by MCP tools.
 */
export const SECRET_DENYLIST_PATTERNS = [
	'.env*',
	'*.pem',
	'*.key',
	'*.p12',
	'*.pfx',
	'*.keystore',
	'*.jks',
	'id_rsa*',
	'id_ed25519*',
	'credentials*.json',
	'service-account*.json',
	'secrets.*',
	'.npmrc',
	'.netrc',
	'*.sqlite',
	'*.sqlite3',
	'*.db',
	'*.dump',
	'*.bak',
	'*dump*.sql'
] as const

/**
 * Checks whether a given relative or absolute path matches any pattern on the secret denylist.
 * Evaluates both the file's basename and path components.
 */
export function isDenylistedPath(filePath: string): boolean {
	const normalized = filePath.replace(/\\/g, '/')
	const base = basename(normalized).toLowerCase()

	// 1. Check path segments for directory-level secrets (e.g. /.env/, /secrets/)
	const segments = normalized.split('/').filter(Boolean)
	for (const segment of segments) {
		const segLower = segment.toLowerCase()
		if (segLower === '.env' || segLower.startsWith('.env.') || segLower === 'secrets' || segLower.startsWith('secrets.')) {
			return true
		}
	}

	// 2. .env and .env.* (including .env.example, .env.local, etc.)
	if (base === '.env' || base.startsWith('.env.')) {
		return true
	}

	// 3. Certificates, private keys and key stores
	if (
		base.endsWith('.pem') ||
		base.endsWith('.key') ||
		base.endsWith('.p12') ||
		base.endsWith('.pfx') ||
		base.endsWith('.keystore') ||
		base.endsWith('.jks') ||
		base.startsWith('id_rsa') ||
		base.startsWith('id_ed25519')
	) {
		return true
	}

	// 4. Credentials, service account tokens, secrets manifests and RC files
	if (
		(base.startsWith('credentials') && base.endsWith('.json')) ||
		(base.startsWith('service-account') && base.endsWith('.json')) ||
		base.startsWith('secrets.') ||
		base === 'secrets' ||
		base === '.npmrc' ||
		base === '.netrc'
	) {
		return true
	}

	// 5. Database binaries, backups, dumps and dump SQL scripts
	if (
		base.endsWith('.sqlite') ||
		base.endsWith('.sqlite3') ||
		base.endsWith('.db') ||
		base.endsWith('.dump') ||
		base.endsWith('.bak') ||
		(base.endsWith('.sql') && base.includes('dump'))
	) {
		return true
	}

	return false
}

/**
 * Returns true if candidate is identical to parent or a descendant path inside parent.
 * Uses path.relative to calculate mathematical path relationship without hardcoding folder names.
 */
export function isDescendantOf(parent: string, candidate: string): boolean {
	const resolvedParent = resolve(parent)
	const resolvedCandidate = resolve(candidate)
	const rel = relative(resolvedParent, resolvedCandidate)
	return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/**
 * Internal filesystem hooks that can be observed/spied on in tests to verify
 * that denylisted secret files and UNC paths are never accessed on disk.
 */
export const fsSecurityHooks = {
	existsSync: (path: string) => existsSync(path),
	realpathSync: (path: string) => realpathSync(path),
	statSync: (path: string) => statSync(path),
	openSync: (path: string, flags: string) => openSync(path, flags),
	readSync: (fd: number, buffer: Buffer, offset: number, length: number, position: number) =>
		readSync(fd, buffer, offset, length, position),
	closeSync: (fd: number) => closeSync(fd),
	readFileSync: (path: string, encoding: BufferEncoding) => readFileSync(path, encoding)
}

const UNC_PATH_REGEX = /^(\\\\[^\\]+\\[^\\]+|\/\/[^/]+\/[^/]+)/

/**
 * Returns true if the input string is a UNC / network share path (\\server\share or //server/share).
 */
export function isUncPath(p: string): boolean {
	if (!p || typeof p !== 'string') return false
	const trimmed = p.trim()
	return (
		p.startsWith('\\\\') ||
		p.startsWith('//') ||
		trimmed.startsWith('\\\\') ||
		trimmed.startsWith('//') ||
		/^[\\/]{2}/.test(trimmed) ||
		UNC_PATH_REGEX.test(trimmed)
	)
}

/**
 * Immediately rejects UNC paths without invoking any filesystem calls
 * (prevents Windows outbound SMB / NetNTLMv2 hash leakage).
 */
export function assertNotUncPath(p: string): void {
	if (isUncPath(p)) {
		throw new Error('Security Error: UNC paths are strictly forbidden.')
	}
}

/**
 * Safely resolves a path to its canonical real path if it exists,
 * otherwise returns the resolved absolute path.
 * Rejects UNC paths immediately before any filesystem access.
 */
export function toCanonical(p: string): string {
	assertNotUncPath(p)
	const resolved = resolve(p)
	assertNotUncPath(resolved)
	try {
		return fsSecurityHooks.existsSync(resolved) ? fsSecurityHooks.realpathSync(resolved) : resolved
	} catch {
		return resolved
	}
}

/**
 * Pinned initial server workspace root captured at server initialization.
 * Prevents runtime directory changes or client-supplied `cwd` arguments from escaping
 * the startup workspace.
 */
export const INITIAL_SERVER_ROOT: string = toCanonical(process.cwd())

/**
 * Checks whether a given directory contains genuine Katlux / Nuxt / Vue project signals.
 * Rejects generic directories containing only an unrelated package.json.
 */
export function isKatluxWorkspace(dir: string): boolean {
	assertNotUncPath(dir)
	return hasProjectSignals(dir)
}

/**
 * Validates whether a directory possesses genuine Vue/Nuxt/Katlux project signals:
 * 1. nuxt.config.{ts,js,mjs} at root or in apps/* (supporting monorepos like KatluxShowcase)
 * 2. package.json with dependencies or devDependencies including vue, nuxt, vue-tsc, or @katlux/*
 * 3. workspaces containing packages with Vue/Nuxt/Katlux signals.
 */
export function hasProjectSignals(dir: string): boolean {
	assertNotUncPath(dir)
	const resolved = resolve(dir)
	assertNotUncPath(resolved)

	// 1. Direct nuxt.config at root
	if (
		fsSecurityHooks.existsSync(resolve(resolved, 'nuxt.config.ts')) ||
		fsSecurityHooks.existsSync(resolve(resolved, 'nuxt.config.js')) ||
		fsSecurityHooks.existsSync(resolve(resolved, 'nuxt.config.mjs'))
	) {
		return true
	}

	// 2. Monorepo sub-apps: apps/*/nuxt.config.{ts,js,mjs}
	const appsDir = resolve(resolved, 'apps')
	if (fsSecurityHooks.existsSync(appsDir)) {
		try {
			const subdirs = readdirSync(appsDir, { withFileTypes: true })
			for (const sub of subdirs) {
				if (sub.isDirectory()) {
					const p = resolve(appsDir, sub.name)
					if (
						fsSecurityHooks.existsSync(resolve(p, 'nuxt.config.ts')) ||
						fsSecurityHooks.existsSync(resolve(p, 'nuxt.config.js')) ||
						fsSecurityHooks.existsSync(resolve(p, 'nuxt.config.mjs'))
					) {
						return true
					}
				}
			}
		} catch {
			// ignore directory read error
		}
	}

	// 3. Inspect package.json for Vue, Nuxt, vue-tsc, or @katlux/* packages
	const pkgPath = resolve(resolved, 'package.json')
	if (fsSecurityHooks.existsSync(pkgPath)) {
		try {
			const pkgContent = readFileSync(pkgPath, 'utf-8')
			const pkg = JSON.parse(pkgContent)
			const deps = {
				...(pkg.dependencies || {}),
				...(pkg.devDependencies || {}),
				...(pkg.peerDependencies || {})
			}
			const depKeys = Object.keys(deps)
			if (depKeys.some((k) => k === 'vue' || k === 'nuxt' || k === 'vue-tsc' || k.startsWith('@katlux/'))) {
				return true
			}

			// Check monorepo workspace packages
			if (pkg.workspaces) {
				const patterns: string[] = Array.isArray(pkg.workspaces)
					? pkg.workspaces
					: Array.isArray(pkg.workspaces.packages)
						? pkg.workspaces.packages
						: []
				for (const pat of patterns) {
					const cleanPat = pat.replace(/\/\*$/, '')
					const targetFolder = resolve(resolved, cleanPat)
					if (fsSecurityHooks.existsSync(targetFolder)) {
						try {
							const subdirs = readdirSync(targetFolder, { withFileTypes: true })
							for (const sub of subdirs) {
								if (sub.isDirectory()) {
									const wsPkgPath = resolve(targetFolder, sub.name, 'package.json')
									if (fsSecurityHooks.existsSync(wsPkgPath)) {
										const wsPkg = JSON.parse(readFileSync(wsPkgPath, 'utf-8'))
										const wsDeps = {
											...(wsPkg.dependencies || {}),
											...(wsPkg.devDependencies || {}),
											...(wsPkg.peerDependencies || {})
										}
										if (
											Object.keys(wsDeps).some(
												(k) =>
													k === 'vue' ||
													k === 'nuxt' ||
													k === 'vue-tsc' ||
													k.startsWith('@katlux/')
											)
										) {
											return true
										}
									}
								}
							}
						} catch {
							// ignore
						}
					}
				}
			}
		} catch {
			// ignore JSON parse error
		}
	}

	return false
}

/**
 * Validates and confines a user-supplied cwd strictly to either:
 * 1. Inside the pinned initial server project workspace (INITIAL_SERVER_ROOT)
 * 2. Inside the OS temporary directory (os.tmpdir()) for isolated unit tests
 *
 * Rejects UNC paths before any filesystem calls and rejects arbitrary external directories
 * on disk even if they contain a package.json or nuxt.config.
 * Throws an explicit Security Error if the path escapes these boundaries.
 */
export function assertSafeWorkspace(cwd: string = process.cwd()): string {
	assertNotUncPath(cwd)

	const resolved = resolve(cwd)
	assertNotUncPath(resolved)

	// Block filesystem roots ('/' or 'C:\')
	const isFilesystemRoot = resolved === resolve('/') || /^[a-zA-Z]:\\?$/.test(resolved)
	if (isFilesystemRoot) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}

	const canonicalTarget = toCanonical(resolved)

	// 1. Allowed strictly if inside the pinned initial server project workspace (INITIAL_SERVER_ROOT)
	if (isDescendantOf(INITIAL_SERVER_ROOT, canonicalTarget)) {
		return resolved
	}

	// 2. Allowed if inside the OS temporary directory (os.tmpdir()) for isolated test runners
	const canonicalTmp = toCanonical(tmpdir())
	if (isDescendantOf(canonicalTmp, canonicalTarget)) {
		return resolved
	}

	throw new Error(
		`Security Error: Directory "${cwd}" is outside the allowed project workspace (${INITIAL_SERVER_ROOT}).`
	)
}

/**
 * Stricter inspection root validation for workspace introspection crawlers (TASK-057-1).
 * Runs UNC check and assertSafeWorkspace(cwd), rejects filesystem root and user home directory,
 * and requires genuine Vue, Nuxt, or Katlux project signals.
 */
export function assertInspectableRoot(cwd: string = process.cwd()): string {
	assertNotUncPath(cwd)

	const resolved = resolve(cwd)
	assertNotUncPath(resolved)

	// Block filesystem roots ('/' or 'C:\')
	const isFilesystemRoot = resolved === resolve('/') || /^[a-zA-Z]:\\?$/.test(resolved)
	if (isFilesystemRoot) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}

	const canonicalTarget = toCanonical(resolved)

	// Block user home directory itself
	const canonicalHome = toCanonical(homedir())
	if (canonicalTarget === canonicalHome) {
		throw new Error(`Security Error: User home directory "${cwd}" cannot be inspected as a project root.`)
	}

	// Must pass standard safe workspace confinement (pinned to INITIAL_SERVER_ROOT or tmpdir())
	assertSafeWorkspace(cwd)

	// Must possess project signals
	if (hasProjectSignals(canonicalTarget)) {
		return canonicalTarget
	}

	throw new Error(
		`Security Error: Directory "${cwd}" is not a recognized Vue/Nuxt/Katlux project (missing nuxt.config or Vue/Nuxt/Katlux dependencies).`
	)
}

/**
 * Safely reads a file with strict security boundaries:
 * 1. Rejects UNC paths BEFORE any filesystem operations.
 * 2. Checks secret denylist BEFORE opening/reading any bytes (guarantees denylisted files are never opened).
 * 3. Confines target path to realRoot, rejecting symlink escapes.
 * 4. Enforces max file size (default 512 KB) without allocating oversized buffers.
 * 5. Detects binary files (NUL byte \0 in first 8 KB) and skips them.
 *
 * Returns file content as string if valid, or null if file doesn't exist, is oversized, or is binary.
 * Throws an explicit Security Error on UNC paths, symlink escapes, or denylisted file accesses.
 */
export function safeReadFile(root: string, relPath: string, options?: ISafeReadOptions): string | null {
	assertNotUncPath(root)
	assertNotUncPath(relPath)

	// 1. Secret denylist check BEFORE any filesystem operations
	if (isDenylistedPath(relPath)) {
		throw new Error(`Security Error: File "${relPath}" is on the secret denylist and cannot be read.`)
	}

	const resolvedRoot = resolve(root)
	assertNotUncPath(resolvedRoot)

	const realRoot = fsSecurityHooks.realpathSync(resolvedRoot)
	const targetPath = resolve(realRoot, relPath)
	assertNotUncPath(targetPath)

	if (isDenylistedPath(targetPath)) {
		throw new Error(`Security Error: File "${relPath}" is on the secret denylist and cannot be read.`)
	}

	if (!fsSecurityHooks.existsSync(targetPath)) {
		return null
	}

	// 2. Reject symlink escapes and symlinked denylist targets
	const realTarget = fsSecurityHooks.realpathSync(targetPath)
	if (!isDescendantOf(realRoot, realTarget)) {
		throw new Error(`Security Error: Path "${relPath}" resolves outside root "${root}".`)
	}
	if (isDenylistedPath(realTarget)) {
		throw new Error(`Security Error: File "${relPath}" resolves to a secret denylist path and cannot be read.`)
	}

	// 3. Enforce max file size
	const stat = fsSecurityHooks.statSync(realTarget)
	if (!stat.isFile()) {
		return null
	}
	const maxSize = options?.maxSize ?? 512 * 1024
	if (stat.size > maxSize) {
		return null
	}

	// 4. Binary detection (NUL byte in first 8 KB)
	const encoding = options?.encoding ?? 'utf-8'
	const checkSize = Math.min(stat.size, 8192)
	const fd = fsSecurityHooks.openSync(realTarget, 'r')
	let headBuf: Buffer | null = null
	let bytesRead = 0
	let isBinary = false

	try {
		headBuf = Buffer.alloc(checkSize)
		bytesRead = fsSecurityHooks.readSync(fd, headBuf, 0, checkSize, 0)
		if (headBuf.subarray(0, bytesRead).includes(0)) {
			isBinary = true
		}
	} finally {
		fsSecurityHooks.closeSync(fd)
	}

	if (isBinary) {
		return null
	}

	// If file fits within the head buffer, convert directly without re-reading
	if (stat.size <= bytesRead && headBuf) {
		return headBuf.subarray(0, bytesRead).toString(encoding)
	}

	// Otherwise read remaining content
	return fsSecurityHooks.readFileSync(realTarget, encoding)
}
