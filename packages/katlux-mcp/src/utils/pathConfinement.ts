import { resolve, relative, isAbsolute } from 'node:path'
import { existsSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'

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
 * Safely resolves a path to its canonical real path if it exists,
 * otherwise returns the resolved absolute path.
 */
function toCanonical(p: string): string {
	const resolved = resolve(p)
	try {
		return existsSync(resolved) ? realpathSync(resolved) : resolved
	} catch {
		return resolved
	}
}

/**
 * Checks whether a given directory is a recognized Katlux / Nuxt project workspace
 * by inspecting our system's project manifests.
 */
export function isKatluxWorkspace(dir: string): boolean {
	const resolved = resolve(dir)
	return (
		existsSync(resolve(resolved, 'nuxt.config.ts')) ||
		existsSync(resolve(resolved, 'nuxt.config.js')) ||
		existsSync(resolve(resolved, 'app.config.ts')) ||
		existsSync(resolve(resolved, 'package.json'))
	)
}

/**
 * Validates and confines a user-supplied cwd to either:
 * 1. Inside the active project workspace (process.cwd())
 * 2. Inside the OS temporary directory (os.tmpdir()) for test runners and ephemeral scratchpads
 * 3. A validated Katlux / Nuxt project directory containing project manifests
 *
 * Uses pure relative boundary containment (path.relative) instead of hardcoding OS folder names.
 * Throws an explicit Security Error if the path escapes these boundaries.
 */
export function assertSafeWorkspace(cwd: string = process.cwd()): string {
	const resolved = resolve(cwd)
	const canonicalTarget = toCanonical(resolved)

	// Block filesystem roots ('/' or 'C:\')
	const isFilesystemRoot = resolved === resolve('/') || /^[a-zA-Z]:\\?$/.test(resolved)
	if (isFilesystemRoot) {
		throw new Error(`Security Error: Root filesystem "${cwd}" is not an allowed workspace directory.`)
	}

	// 1. Allowed if inside the active project workspace (process.cwd())
	const canonicalWorkspace = toCanonical(process.cwd())
	if (isDescendantOf(canonicalWorkspace, canonicalTarget)) {
		return resolved
	}

	// 2. Allowed if inside the OS temporary directory (os.tmpdir())
	const canonicalTmp = toCanonical(tmpdir())
	if (isDescendantOf(canonicalTmp, canonicalTarget)) {
		return resolved
	}

	// 3. Allowed if an explicit cwd points to a recognized Katlux/Nuxt project workspace
	if (isKatluxWorkspace(canonicalTarget)) {
		return resolved
	}

	throw new Error(
		`Security Error: Directory "${cwd}" is outside the allowed project workspace (${canonicalWorkspace}).`
	)
}
