import { resolve, relative, isAbsolute } from 'node:path'
import { existsSync, realpathSync, readFileSync, statSync, openSync, readSync, closeSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { DEFAULT_MAX_JSON_BYTES, safeJsonParse } from './safeJson.js'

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
	'*.env',
	'.dev.vars',
	'*.pem',
	'*.key',
	'*.p12',
	'*.pfx',
	'*.keystore',
	'*.jks',
	'*.crt',
	'*.cer',
	'*.der',
	'*.csr',
	'*.asc',
	'*.gpg',
	'*.pgp',
	'*.age',
	'*.kdbx',
	'*.ovpn',
	'id_rsa*',
	'id_ed25519*',
	'id_ed25519_sk*',
	'id_ecdsa*',
	'id_dsa*',
	'.ssh/*',
	'credentials*.json',
	'service-account*.json',
	'secrets.*',
	'kubeconfig*',
	'.kube/*',
	'.npmrc',
	'.netrc',
	'.pypirc',
	'.yarnrc*',
	'.gemrc',
	'.git-credentials',
	'.pgpass',
	'.my.cnf',
	'.s3cfg',
	'.aws/*',
	'.gcloud/*',
	'master.key',
	'*.sqlite',
	'*.sqlite3',
	'*.db',
	'*.dump',
	'*.bak',
	'*dump*.sql'
] as const

/**
 * Strips a leading Windows drive letter prefix (e.g. `C:`) before NTFS ADS colon checks.
 */
function stripDrivePrefix(p: string): string {
	const trimmed = p.trim()
	return /^[a-zA-Z]:/.test(trimmed) ? trimmed.slice(2) : trimmed
}

/**
 * Returns true if the input path contains a Windows NTFS Alternate Data Stream suffix
 * (e.g., `.npmrc::$DATA`, `file:$DATA`, `file:stream`) after any leading drive letter.
 */
export function hasNtfsAdsPath(p: string): boolean {
	if (!p || typeof p !== 'string') return false
	return stripDrivePrefix(p).includes(':')
}

/**
 * Immediately rejects Windows NTFS Alternate Data Stream paths without invoking filesystem calls.
 */
export function assertNotNtfsAdsPath(p: string): void {
	if (hasNtfsAdsPath(p)) {
		throw new Error('Security Error: NTFS Alternate Data Stream paths are strictly forbidden.')
	}
}

/**
 * Checks whether a given relative or absolute path matches any pattern on the secret denylist.
 * Evaluates both the file's basename and path components, stripping any NTFS ADS stream suffixes.
 */
export function isDenylistedPath(filePath: string): boolean {
	const normalized = filePath.replace(/\\/g, '/').replace(/^[a-zA-Z]:/, '')
	const stripAds = (seg: string): string => {
		const colonIdx = seg.indexOf(':')
		return colonIdx === -1 ? seg : seg.slice(0, colonIdx)
	}

	const segments = normalized.split('/').filter(Boolean).map(stripAds).filter(Boolean)
	const base = (segments[segments.length - 1] ?? '').toLowerCase()

	for (const segment of segments) {
		const segLower = segment.toLowerCase()
		if (
			segLower.startsWith('.env') ||
			segLower.endsWith('.env') ||
			segLower === 'secrets' ||
			segLower.startsWith('secrets.') ||
			segLower === '.ssh' ||
			segLower === '.kube' ||
			segLower === '.aws' ||
			segLower === '.gcloud' ||
			segLower === 'node_modules'
		) {
			return true
		}
	}

	if (base.startsWith('.env') || base.endsWith('.env') || base === '.dev.vars') {
		return true
	}

	if (
		base.endsWith('.pem') ||
		base.endsWith('.key') ||
		base.endsWith('.p12') ||
		base.endsWith('.pfx') ||
		base.endsWith('.keystore') ||
		base.endsWith('.jks') ||
		base.endsWith('.crt') ||
		base.endsWith('.cer') ||
		base.endsWith('.der') ||
		base.endsWith('.csr') ||
		base.endsWith('.asc') ||
		base.endsWith('.gpg') ||
		base.endsWith('.pgp') ||
		base.endsWith('.age') ||
		base.endsWith('.kdbx') ||
		base.endsWith('.ovpn') ||
		base.startsWith('id_rsa') ||
		base.startsWith('id_ed25519') ||
		base.startsWith('id_ecdsa') ||
		base.startsWith('id_dsa')
	) {
		return true
	}

	if (
		(base.startsWith('credentials') && base.endsWith('.json')) ||
		(base.startsWith('service-account') && base.endsWith('.json')) ||
		base.startsWith('secrets.') ||
		base === 'secrets' ||
		base.startsWith('kubeconfig') ||
		base === '.npmrc' ||
		base === '.netrc' ||
		base === '.pypirc' ||
		base.startsWith('.yarnrc') ||
		base === '.gemrc' ||
		base === '.git-credentials' ||
		base === '.pgpass' ||
		base === '.my.cnf' ||
		base === '.s3cfg' ||
		base === 'master.key'
	) {
		return true
	}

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
 * Immediately rejects UNC paths without invoking any filesystem calls.
 */
export function assertNotUncPath(p: string): void {
	if (isUncPath(p)) {
		throw new Error('Security Error: UNC paths are strictly forbidden.')
	}
}

/**
 * Safely resolves a path to its canonical real path if it exists,
 * otherwise returns the resolved absolute path.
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
 */
export const INITIAL_SERVER_ROOT: string = toCanonical(process.cwd())

function readPackageManifestObject(pkgPath: string): Record<string, unknown> | null {
	if (!fsSecurityHooks.existsSync(pkgPath)) return null
	try {
		const stat = fsSecurityHooks.statSync(pkgPath)
		if (!stat.isFile() || stat.size > DEFAULT_MAX_JSON_BYTES) return null
		const raw = fsSecurityHooks.readFileSync(pkgPath, 'utf-8') as string
		const parsed = safeJsonParse<unknown>(raw)
		return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: null
	} catch {
		return null
	}
}

function addManifestDependencyKeys(depKeys: Set<string>, pkg: Record<string, unknown>): void {
	for (const section of ['dependencies', 'devDependencies', 'peerDependencies'] as const) {
		const deps = pkg[section]
		if (deps && typeof deps === 'object' && !Array.isArray(deps)) {
			for (const k of Object.keys(deps)) {
				depKeys.add(k)
			}
		}
	}
}

function collectWorkspaceDepKeys(resolved: string): Set<string> {
	const depKeys = new Set<string>()
	const pkgPath = resolve(resolved, 'package.json')
	const pkg = readPackageManifestObject(pkgPath)
	if (!pkg) return depKeys

	addManifestDependencyKeys(depKeys, pkg)

	if (pkg.workspaces) {
		const workspacesObj =
			typeof pkg.workspaces === 'object' && !Array.isArray(pkg.workspaces)
				? (pkg.workspaces as Record<string, unknown>)
				: null
		const patterns: unknown[] = Array.isArray(pkg.workspaces)
			? pkg.workspaces
			: workspacesObj && Array.isArray(workspacesObj.packages)
				? workspacesObj.packages
				: []
		for (const pat of patterns) {
			if (typeof pat !== 'string') continue
			const cleanPat = pat.replace(/\/\*$/, '')
			const targetFolder = resolve(resolved, cleanPat)
			if (!isDescendantOf(resolved, targetFolder)) continue
			if (!fsSecurityHooks.existsSync(targetFolder)) continue
			try {
				const subdirs = readdirSync(targetFolder, { withFileTypes: true })
				for (const sub of subdirs) {
					if (!sub.isDirectory()) continue
					const wsPkgPath = resolve(targetFolder, sub.name, 'package.json')
					const wsPkg = readPackageManifestObject(wsPkgPath)
					if (!wsPkg) continue
					if (typeof wsPkg.name === 'string' && wsPkg.name) {
						depKeys.add(wsPkg.name)
					}
					addManifestDependencyKeys(depKeys, wsPkg)
				}
			} catch {
				// ignore
			}
		}
	}
	return depKeys
}

/**
 * Checks whether a workspace specifically uses `@katlux/*` UI / Provider / Preset packages
 * (or is the Katlux monorepo itself). Used by `@katlux/mcp-helper` to gate Katlux-only tooling.
 */
export function hasKatluxPackages(dir: string): boolean {
	assertNotUncPath(dir)
	const resolved = resolve(dir)
	assertNotUncPath(resolved)
	const keys = collectWorkspaceDepKeys(resolved)
	for (const k of keys) {
		if (
			k === '@katlux/toolkit' ||
			k === '@katlux/providers' ||
			k.startsWith('@katlux/preset-') ||
			k.startsWith('@katlux/block-')
		) {
			return true
		}
	}
	return false
}

/**
 * Checks whether a given directory contains genuine Katlux / Nuxt / Vue project signals.
 * Rejects generic directories containing only an unrelated package.json.
 */
export function isKatluxWorkspace(dir: string): boolean {
	assertNotUncPath(dir)
	return hasProjectSignals(dir)
}

/**
 * Validates whether a directory possesses genuine Vue/Nuxt/Katlux project signals.
 */
export function hasProjectSignals(dir: string): boolean {
	assertNotUncPath(dir)
	const resolved = resolve(dir)
	assertNotUncPath(resolved)

	if (
		fsSecurityHooks.existsSync(resolve(resolved, 'nuxt.config.ts')) ||
		fsSecurityHooks.existsSync(resolve(resolved, 'nuxt.config.js')) ||
		fsSecurityHooks.existsSync(resolve(resolved, 'nuxt.config.mjs'))
	) {
		return true
	}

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
			// ignore
		}
	}

	const keys = collectWorkspaceDepKeys(resolved)
	for (const k of keys) {
		if (k === 'vue' || k === 'nuxt' || k === 'vue-tsc' || k.startsWith('@katlux/')) {
			return true
		}
	}

	return false
}

/**
 * Validates whether a directory is a recognized software project root (Vue/Nuxt/Katlux, TS, Node, or Git repo).
 */
export function hasInspectableProjectSignals(dir: string): boolean {
	if (hasProjectSignals(dir)) return true
	const resolved = resolve(dir)
	if (
		fsSecurityHooks.existsSync(resolve(resolved, 'tsconfig.json')) ||
		fsSecurityHooks.existsSync(resolve(resolved, '.git'))
	) {
		return true
	}
	const pkgPath = resolve(resolved, 'package.json')
	const pkg = readPackageManifestObject(pkgPath)
	if (pkg) {
		if (
			typeof pkg.name === 'string' ||
			(pkg.dependencies && typeof pkg.dependencies === 'object' && Object.keys(pkg.dependencies).length > 0) ||
			(pkg.devDependencies && typeof pkg.devDependencies === 'object' && Object.keys(pkg.devDependencies).length > 0) ||
			(pkg.scripts && typeof pkg.scripts === 'object' && Object.keys(pkg.scripts).length > 0) ||
			pkg.workspaces
		) {
			return true
		}
	}
	return false
}

let pinnedServerRoot = toCanonical(process.cwd())

function isFilesystemRootPath(rawPath: string, resolvedPath: string): boolean {
	const trimmed = rawPath.trim()
	if (trimmed === '/' || trimmed === '\\' || /^[a-zA-Z]:[\\/]?$/.test(trimmed)) {
		return true
	}
	return resolvedPath === resolve('/') || /^[a-zA-Z]:[\\/]?$/.test(resolvedPath)
}

function getCandidateHomeDirs(): string[] {
	const candidates = new Set<string>()
	const osHome = homedir()
	if (osHome) candidates.add(osHome)
	if (process.env.HOME && isAbsolute(process.env.HOME)) candidates.add(process.env.HOME)
	if (process.env.USERPROFILE && isAbsolute(process.env.USERPROFILE)) candidates.add(process.env.USERPROFILE)
	return Array.from(candidates)
}

function isUserHomeDirPath(targetPath: string, useCanonical: boolean): boolean {
	const resolvedTarget = useCanonical ? toCanonical(targetPath) : resolve(targetPath)
	for (const home of getCandidateHomeDirs()) {
		const resolvedHome = useCanonical ? toCanonical(home) : resolve(home)
		if (resolvedTarget === resolvedHome) {
			return true
		}
	}
	return false
}

/**
 * Pins the server's active workspace root to the given directory.
 * All subsequent `assertSafeWorkspace` calls will reject paths outside this root.
 */
export function pinServerRoot(cwd: string): string {
	assertNotUncPath(cwd)
	assertNotNtfsAdsPath(cwd)
	if (isFilesystemRootPath(cwd, cwd)) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}
	const resolved = resolve(cwd)
	assertNotUncPath(resolved)
	assertNotNtfsAdsPath(resolved)
	if (isFilesystemRootPath(cwd, resolved)) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}
	if (isUserHomeDirPath(resolved, false)) {
		throw new Error(`Security Error: User home directory "${cwd}" cannot be used as a workspace root.`)
	}
	const canonical = toCanonical(resolved)
	if (isFilesystemRootPath(canonical, canonical)) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}
	if (isUserHomeDirPath(canonical, true)) {
		throw new Error(`Security Error: User home directory "${cwd}" cannot be used as a workspace root.`)
	}
	pinnedServerRoot = canonical
	return pinnedServerRoot
}

/**
 * Returns the currently pinned server workspace root.
 */
export function getPinnedServerRoot(): string {
	return pinnedServerRoot
}

/**
 * Test-only helper to pin the server workspace root to a temporary test workspace.
 */
export function setTestServerRoot(cwd: string): string {
	return pinServerRoot(cwd)
}

/**
 * Validates and confines a user-supplied cwd strictly inside the pinned server project workspace.
 */
export function assertSafeWorkspace(cwd: string = process.cwd()): string {
	assertNotUncPath(cwd)
	assertNotNtfsAdsPath(cwd)
	if (isFilesystemRootPath(cwd, cwd)) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}

	const resolved = resolve(cwd)
	assertNotUncPath(resolved)
	assertNotNtfsAdsPath(resolved)

	if (isFilesystemRootPath(cwd, resolved)) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}
	if (isUserHomeDirPath(resolved, false)) {
		throw new Error(`Security Error: User home directory "${cwd}" cannot be used as a workspace root.`)
	}

	const canonicalTarget = toCanonical(resolved)
	if (isFilesystemRootPath(canonicalTarget, canonicalTarget)) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}

	if (!isDescendantOf(pinnedServerRoot, canonicalTarget)) {
		throw new Error(
			`Security Error: Directory "${cwd}" is outside the allowed project workspace (${pinnedServerRoot}).`
		)
	}

	if (isUserHomeDirPath(canonicalTarget, true)) {
		throw new Error(`Security Error: User home directory "${cwd}" cannot be used as a workspace root.`)
	}

	return resolved
}

/**
 * Stricter inspection root validation for workspace introspection crawlers.
 * Rejects UNC paths, NTFS ADS paths, filesystem root, user home directory, and empty/unrecognized directories.
 */
export function assertInspectableRoot(cwd: string = process.cwd()): string {
	assertNotUncPath(cwd)
	assertNotNtfsAdsPath(cwd)
	if (isFilesystemRootPath(cwd, cwd)) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}

	const resolved = resolve(cwd)
	assertNotUncPath(resolved)
	assertNotNtfsAdsPath(resolved)

	if (isFilesystemRootPath(cwd, resolved)) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}

	const canonicalTarget = toCanonical(resolved)
	if (isUserHomeDirPath(canonicalTarget, true)) {
		throw new Error(`Security Error: User home directory "${cwd}" cannot be inspected as a project root.`)
	}

	assertSafeWorkspace(cwd)

	if (hasInspectableProjectSignals(canonicalTarget)) {
		return canonicalTarget
	}

	throw new Error(
		`Security Error: Directory "${cwd}" is not a recognized software project (missing package.json, tsconfig.json, nuxt.config, or .git).`
	)
}

/**
 * Safely reads a file with strict security boundaries.
 */
export function safeReadFile(root: string, relPath: string, options?: ISafeReadOptions): string | null {
	assertNotUncPath(root)
	assertNotUncPath(relPath)
	assertNotNtfsAdsPath(root)

	if (isDenylistedPath(relPath)) {
		throw new Error(`Security Error: File "${relPath}" is on the secret denylist and cannot be read.`)
	}
	assertNotNtfsAdsPath(relPath)

	const resolvedRoot = resolve(root)
	assertNotUncPath(resolvedRoot)
	assertNotNtfsAdsPath(resolvedRoot)

	const realRoot = fsSecurityHooks.realpathSync(resolvedRoot)
	const targetPath = resolve(realRoot, relPath)
	assertNotUncPath(targetPath)

	if (isDenylistedPath(targetPath)) {
		throw new Error(`Security Error: File "${relPath}" is on the secret denylist and cannot be read.`)
	}

	if (!fsSecurityHooks.existsSync(targetPath)) {
		return null
	}

	const realTarget = fsSecurityHooks.realpathSync(targetPath)
	if (!isDescendantOf(realRoot, realTarget)) {
		throw new Error(`Security Error: Path "${relPath}" resolves outside root "${root}".`)
	}
	if (isDenylistedPath(realTarget)) {
		throw new Error(`Security Error: File "${relPath}" resolves to a secret denylist path and cannot be read.`)
	}

	const stat = fsSecurityHooks.statSync(realTarget)
	if (!stat.isFile()) {
		return null
	}
	const maxSize = options?.maxSize ?? 512 * 1024
	if (stat.size > maxSize) {
		return null
	}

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

	if (stat.size <= bytesRead && headBuf) {
		return headBuf.subarray(0, bytesRead).toString(encoding)
	}

	return fsSecurityHooks.readFileSync(realTarget, encoding)
}

