import {
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	renameSync,
	statSync,
	unlinkSync,
	writeFileSync,
	type Dirent,
	type Stats
} from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import {
	assertNotNtfsAdsPath,
	assertNotUncPath,
	assertSafeWorkspace,
	isDenylistedPath,
	isDescendantOf,
	toCanonical
} from './pathConfinement.js'
import type { IWorkspaceFSOptions } from '@katlux/mcp-core/types'

export type { Dirent, Stats } from 'node:fs'

/**
 * Confined filesystem gateway for MCP tools and scanners.
 * Every path is resolved against the workspace root and verified after symlink/junction
 * resolution to prevent escaping the confined workspace root.
 */
export class WorkspaceFS {
	public readonly resolvedRoot: string
	public readonly canonicalRoot: string

	constructor(root: string, options?: IWorkspaceFSOptions) {
		if (options?.trustedRoot) {
			assertNotUncPath(root)
			assertNotNtfsAdsPath(root)
			this.resolvedRoot = resolve(root)
			assertNotUncPath(this.resolvedRoot)
			assertNotNtfsAdsPath(this.resolvedRoot)
		} else {
			this.resolvedRoot = assertSafeWorkspace(root)
		}
		this.canonicalRoot = toCanonical(this.resolvedRoot)
	}

	/**
	 * Resolves a relative or absolute path within the workspace and verifies that
	 * neither the path nor any existing ancestor (including symlinks/junctions) escapes `canonicalRoot`,
	 * nor accesses NTFS ADS suffixes or denylisted secret files.
	 */
	resolveConfined(targetPath: string): string {
		assertNotUncPath(targetPath)
		if (isDenylistedPath(targetPath)) {
			throw new Error(`Security Error: File "${targetPath}" is on the secret denylist and cannot be accessed.`)
		}
		assertNotNtfsAdsPath(targetPath)

		const absPath = resolve(this.resolvedRoot, targetPath)
		assertNotUncPath(absPath)
		assertNotNtfsAdsPath(absPath)

		if (!isDescendantOf(this.resolvedRoot, absPath)) {
			throw new Error(`Security Error: Path "${targetPath}" is outside workspace root "${this.resolvedRoot}".`)
		}
		const relFromRoot = relative(this.resolvedRoot, absPath)
		if (relFromRoot && isDenylistedPath(relFromRoot)) {
			throw new Error(`Security Error: File "${targetPath}" is on the secret denylist and cannot be accessed.`)
		}

		// Walk up to the nearest existing filesystem entry (using lstatSync so broken symlinks are caught)
		let cur = absPath
		while (true) {
			let exists: boolean
			try {
				lstatSync(cur)
				exists = true
			} catch {
				exists = false
			}

			if (exists) {
				let realAncestor: string
				try {
					realAncestor = realpathSync(cur)
				} catch {
					throw new Error(
						`Security Error: Path "${targetPath}" contains an unresolvable symlink at "${cur}".`
					)
				}
				if (!isDescendantOf(this.canonicalRoot, realAncestor)) {
					throw new Error(
						`Security Error: Path "${targetPath}" resolves outside workspace root "${this.canonicalRoot}".`
					)
				}
				const relFromAncestor = relative(cur, absPath)
				const resolved = relFromAncestor ? resolve(realAncestor, relFromAncestor) : realAncestor
				const relReal = relative(this.canonicalRoot, resolved)
				if (relReal && isDenylistedPath(relReal)) {
					throw new Error(
						`Security Error: File "${targetPath}" resolves to a secret denylist path and cannot be accessed.`
					)
				}
				return resolved
			}

			const parent = dirname(cur)
			if (parent === cur) {
				break
			}
			cur = parent
		}

		throw new Error(`Security Error: Could not resolve confined ancestor for "${targetPath}".`)
	}

	exists(targetPath: string): boolean {
		const confined = this.resolveConfined(targetPath)
		return existsSync(confined)
	}

	readFile(targetPath: string, encoding: BufferEncoding = 'utf-8'): string {
		const confined = this.resolveConfined(targetPath)
		return readFileSync(confined, encoding)
	}

	writeFile(targetPath: string, content: string, encoding: BufferEncoding = 'utf-8'): void {
		const confined = this.resolveConfined(targetPath)
		const parentDir = dirname(confined)
		if (!existsSync(parentDir)) {
			mkdirSync(parentDir, { recursive: true })
		}
		writeFileSync(confined, content, encoding)
	}

	mkdir(targetPath: string, options: { recursive?: boolean } = { recursive: true }): void {
		const confined = this.resolveConfined(targetPath)
		mkdirSync(confined, options)
	}

	readdir(targetPath: string): Dirent[] {
		const confined = this.resolveConfined(targetPath)
		return readdirSync(confined, { withFileTypes: true })
	}

	rename(oldPath: string, newPath: string): void {
		const confinedOld = this.resolveConfined(oldPath)
		const confinedNew = this.resolveConfined(newPath)
		renameSync(confinedOld, confinedNew)
	}

	unlink(targetPath: string): void {
		const confined = this.resolveConfined(targetPath)
		unlinkSync(confined)
	}

	realpath(targetPath: string): string {
		return this.resolveConfined(targetPath)
	}

	stat(targetPath: string): Stats {
		const confined = this.resolveConfined(targetPath)
		return statSync(confined)
	}
}

export function createWorkspaceFS(root: string): WorkspaceFS {
	return new WorkspaceFS(root)
}

