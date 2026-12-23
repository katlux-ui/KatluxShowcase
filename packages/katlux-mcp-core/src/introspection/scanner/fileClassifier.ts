/**
 * Workspace file discovery, classification, and bounded directory walker.
 */

import { basename, extname } from 'node:path'
import { isDenylistedPath } from '../../utils/pathConfinement.js'
import { WorkspaceFS, type Dirent } from '../../utils/workspaceFs.js'
import { GitIgnoreMatcher } from '../gitignore.js'
import type { TFileKind, ISkippedStats } from '@katlux/mcp-core/types'

export const EXCLUDED_DIRS = new Set([
	'node_modules',
	'.nuxt',
	'.output',
	'dist',
	'build',
	'.git',
	'coverage',
	'.vercel',
	'.netlify',
	'.cache'
])

const LOCKFILES = new Set(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb'])

export const DEFAULT_WALK_MAX_FILES = 20_000
export const DEFAULT_WALK_TIMEOUT_MS = 30_000

export interface IWalkOptions {
	yieldEvery?: number
	maxFiles?: number
	timeoutMs?: number
}

export interface IWalkResult {
	totalWalked: number
	skipped: ISkippedStats
	truncated: boolean
	truncationReason?: 'maxFiles' | 'timeout'
}

function isTestFilePath(normalized: string, base: string): boolean {
	return (
		/\.(?:spec|test|steps)\.(?:ts|js|mjs)$/i.test(base) ||
		normalized.endsWith('.feature') ||
		normalized.startsWith('tests/') ||
		normalized.includes('/tests/') ||
		normalized.startsWith('__tests__/') ||
		normalized.includes('/__tests__/') ||
		normalized.startsWith('e2e/') ||
		normalized.includes('/e2e/')
	)
}

export function isLocaleFilePath(relPath: string): boolean {
	const normalized = relPath.replace(/\\/g, '/')
	const base = basename(normalized)
	const ext = extname(normalized).toLowerCase()

	if (ext !== '.json' && ext !== '.ts' && ext !== '.js' && ext !== '.mjs') {
		return false
	}
	if (
		LOCKFILES.has(base) ||
		base === 'package.json' ||
		base === 'tsconfig.json' ||
		/^tsconfig\..+\.json$/i.test(base) ||
		/^i18n\.config\.(ts|js|mjs)$/i.test(base) ||
		normalized.endsWith('.d.ts') ||
		isDenylistedPath(normalized) ||
		isTestFilePath(normalized, base)
	) {
		return false
	}

	const inLocaleDir =
		normalized.startsWith('locales/') ||
		normalized.includes('/locales/') ||
		normalized.startsWith('i18n/') ||
		normalized.includes('/i18n/')

	if (inLocaleDir) {
		return true
	}

	return base === 'en.json' || base === 'en.ts'
}

export function isInspectableSourceFile(relPath: string): { inspectable: boolean; kind?: TFileKind; extGroup?: string } {
	const normalized = relPath.replace(/\\/g, '/')
	const base = basename(normalized)
	const ext = extname(normalized).toLowerCase()

	if (LOCKFILES.has(base) || base.endsWith('.map')) {
		return { inspectable: false, extGroup: 'other' }
	}

	if (isDenylistedPath(normalized)) {
		return { inspectable: false, extGroup: 'other' }
	}

	const isTestPath = isTestFilePath(normalized, base)

	if (
		base === 'package.json' ||
		base === 'tsconfig.json' ||
		/^tsconfig\..+\.json$/i.test(base) ||
		/^(?:nuxt|app|vitest|vite|playwright|eslint|prettier|tailwind|postcss|drizzle)\.config\.(?:ts|js|mjs|cjs)$/i.test(base) ||
		/^\.(?:eslintrc|prettierrc|stylelintrc)(?:\.(?:json|js|cjs|mjs|yaml|yml))?$/i.test(base)
	) {
		if (isTestPath && ext !== '.json' && ext !== '.yaml' && ext !== '.yml') {
			return { inspectable: true, kind: 'test', extGroup: 'tsJs' }
		}
		return {
			inspectable: true,
			kind: 'config',
			extGroup: ext === '.json' || ext === '.yaml' || ext === '.yml' ? 'other' : 'tsJs'
		}
	}

	if (isLocaleFilePath(normalized)) {
		return { inspectable: true, kind: 'locale', extGroup: 'tsJs' }
	}

	const isArchivePath = normalized.startsWith('archive/') || normalized.includes('/archive/')
	const isTaskMdDir =
		normalized.startsWith('todo/') ||
		normalized.includes('/todo/') ||
		normalized.startsWith('tasks/') ||
		normalized.includes('/tasks/')
	if (isTaskMdDir && isArchivePath && ext === '.md') {
		return { inspectable: false, extGroup: 'todoMd' }
	}
	if (!isTestPath && !isArchivePath && isTaskMdDir && ext === '.md') {
		return { inspectable: true, kind: 'todo', extGroup: 'todoMd' }
	}

	if (!isArchivePath && (ext === '.md' || ext === '.mdx')) {
		return { inspectable: true, kind: 'doc', extGroup: 'other' }
	}

	if (ext === '.vue') {
		if (isTestPath) {
			return { inspectable: true, kind: 'test', extGroup: 'vue' }
		}
		const isPage = normalized.includes('/pages/') || normalized.startsWith('pages/')
		return {
			inspectable: true,
			kind: isPage ? 'vue-page' : 'vue-component',
			extGroup: 'vue'
		}
	}

	if (ext === '.ts' || ext === '.js' || ext === '.mjs' || ext === '.cjs') {
		if (isTestPath) {
			return { inspectable: true, kind: 'test', extGroup: 'tsJs' }
		}
		if (normalized.endsWith('.d.ts')) {
			return { inspectable: true, kind: 'type-declaration', extGroup: 'tsJs' }
		}
		if (/\.config\.(?:ts|js|mjs|cjs)$/i.test(base)) {
			return { inspectable: true, kind: 'config', extGroup: 'tsJs' }
		}
		if (
			normalized.includes('/server/api/') ||
			normalized.startsWith('server/api/') ||
			normalized.includes('/server/routes/') ||
			normalized.startsWith('server/routes/')
		) {
			return { inspectable: true, kind: 'server-route', extGroup: 'tsJs' }
		}
		if (
			normalized.includes('/composables/') ||
			normalized.startsWith('composables/') ||
			base.startsWith('use')
		) {
			return { inspectable: true, kind: 'composable', extGroup: 'tsJs' }
		}
		if (base.toLowerCase().includes('provider')) {
			return { inspectable: true, kind: 'provider', extGroup: 'tsJs' }
		}
		return { inspectable: true, kind: 'other', extGroup: 'tsJs' }
	}

	if (ext === '.feature') {
		return { inspectable: true, kind: 'test', extGroup: 'other' }
	}

	if (ext === '.scss' || ext === '.css') {
		return { inspectable: true, kind: isTestPath ? 'test' : 'other', extGroup: 'scssCss' }
	}

	if (ext === '.sql') {
		return { inspectable: true, kind: isTestPath ? 'test' : 'sql', extGroup: 'sqlPrisma' }
	}

	if (ext === '.prisma') {
		return { inspectable: true, kind: isTestPath ? 'test' : 'prisma', extGroup: 'sqlPrisma' }
	}

	if (!isTestPath && (ext === '.json' || ext === '.yaml' || ext === '.yml' || ext === '.toml')) {
		return { inspectable: true, kind: 'config', extGroup: 'other' }
	}

	return { inspectable: false, extGroup: 'other' }
}

export async function walkProjectWorkspace(
	root: string,
	onFile: (relPath: string, stat: { mtimeMs: number; size: number }, deadlineMs: number) => Promise<void> | void,
	options: IWalkOptions = {}
): Promise<IWalkResult> {
	const yieldEvery = options.yieldEvery ?? 50
	const maxFiles = options.maxFiles ?? DEFAULT_WALK_MAX_FILES
	const timeoutMs = options.timeoutMs ?? DEFAULT_WALK_TIMEOUT_MS
	const startTime = Date.now()
	const deadlineMs = startTime + timeoutMs
	const gitignoreMatcher = new GitIgnoreMatcher()
	const wfs = new WorkspaceFS(root, { trustedRoot: true })

	try {
		if (wfs.exists('.gitignore')) {
			const content = wfs.readFile('.gitignore', 'utf-8')
			gitignoreMatcher.addGitIgnore(content, '')
		}
	} catch {
		// ignore
	}

	const skipped: ISkippedStats = {
		gitignore: 0,
		denylist: 0,
		binary: 0,
		oversized: 0,
		extensions: {
			vue: 0,
			tsJs: 0,
			scssCss: 0,
			sqlPrisma: 0,
			todoMd: 0,
			other: 0
		}
	}

	let fileCounter = 0
	let truncated = false
	let truncationReason: 'maxFiles' | 'timeout' | undefined

	function checkBounds(): boolean {
		if (truncated) return true
		if (fileCounter >= maxFiles) {
			truncated = true
			truncationReason = 'maxFiles'
			return true
		}
		if (Date.now() - startTime >= timeoutMs) {
			truncated = true
			truncationReason = 'timeout'
			return true
		}
		return false
	}

	async function walkDir(relDir: string): Promise<void> {
		if (checkBounds()) return

		let entries: Dirent[] = []
		try {
			entries = wfs.readdir(relDir || '.')
		} catch {
			return
		}

		const localGitIgnore = entries.find((e) => e.isFile() && String(e.name) === '.gitignore')
		if (localGitIgnore && relDir) {
			try {
				const nestedContent = wfs.readFile(`${relDir}/.gitignore`, 'utf-8')
				gitignoreMatcher.addGitIgnore(nestedContent, relDir)
			} catch {
				// ignore
			}
		}

		for (const entry of entries) {
			if (checkBounds()) return

			const entryName = String(entry.name)
			const entryRelPath = relDir ? `${relDir}/${entryName}` : entryName

			if (entry.isDirectory()) {
				if (EXCLUDED_DIRS.has(entryName)) continue
				if (gitignoreMatcher.isIgnored(entryRelPath, true)) {
					skipped.gitignore++
					continue
				}
				await walkDir(entryRelPath)
				if (truncated) return
			} else if (entry.isFile()) {
				if (isDenylistedPath(entryRelPath)) {
					skipped.denylist++
					continue
				}

				if (gitignoreMatcher.isIgnored(entryRelPath, false)) {
					skipped.gitignore++
					continue
				}

				const check = isInspectableSourceFile(entryRelPath)
				if (!check.inspectable) {
					if (check.extGroup === 'vue') skipped.extensions.vue++
					else if (check.extGroup === 'tsJs') skipped.extensions.tsJs++
					else if (check.extGroup === 'scssCss') skipped.extensions.scssCss++
					else if (check.extGroup === 'sqlPrisma') skipped.extensions.sqlPrisma++
					else if (check.extGroup === 'todoMd') skipped.extensions.todoMd++
					else skipped.extensions.other++
					continue
				}

				let stat: { mtimeMs: number; size: number }
				try {
					stat = wfs.stat(entryRelPath)
				} catch {
					continue
				}

				if (checkBounds()) return
				if (fileCounter > 0 && fileCounter % yieldEvery === 0) {
					await new Promise((res) => setImmediate(res))
					if (checkBounds()) return
				}

				fileCounter++
				await onFile(entryRelPath, stat, deadlineMs)
				if (checkBounds()) return
			}
		}
	}

	await walkDir('')
	return { totalWalked: fileCounter, skipped, truncated, truncationReason }
}

