/**
 * Semver parsing, package version gate evaluation, and inline code annotation extraction.
 */

import { join } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { redactCommentMessage } from '../redact.js'
import type { TFileKind, IPackageVersionGate, IAnnotationFact } from '../types.js'

export const NON_ISSUE_STANDARD_KEYS = new Set([
	'UTF-8', 'UTF-16', 'UTF-32',
	'SHA-1', 'SHA-224', 'SHA-256', 'SHA-384', 'SHA-512',
	'AES-128', 'AES-192', 'AES-256',
	'RSA-2048', 'RSA-4096',
	'PKCS-1', 'PKCS-8', 'PKCS-12',
	'ISO-8601', 'X-509', 'TLS-1', 'HTTP-2',
	'HS-256', 'RS-256', 'ES-256'
])

/**
 * Zero-dependency Semver parser.
 */
export function parseSemver(v: string): { major: number; minor: number; patch: number; prerelease?: string } {
	const cleaned = v.trim().replace(/^[v^~=><\s]+/, '')
	const [core, ...preParts] = cleaned.split('-')
	const prerelease = preParts.length > 0 ? preParts.join('-') : undefined
	const segments = core.split('.').map((s) => {
		const num = parseInt(s, 10)
		return isNaN(num) ? 0 : num
	})
	return {
		major: segments[0] ?? 0,
		minor: segments[1] ?? 0,
		patch: segments[2] ?? 0,
		prerelease
	}
}

/**
 * Compares two semver version strings.
 * Returns > 0 if v1 > v2, < 0 if v1 < v2, 0 if equal.
 */
export function compareSemver(v1: string, v2: string): number {
	const p1 = parseSemver(v1)
	const p2 = parseSemver(v2)

	if (p1.major !== p2.major) return p1.major - p2.major
	if (p1.minor !== p2.minor) return p1.minor - p2.minor
	if (p1.patch !== p2.patch) return p1.patch - p2.patch

	// Versions without prerelease have higher precedence than those with prerelease
	if (!p1.prerelease && p2.prerelease) return 1
	if (p1.prerelease && !p2.prerelease) return -1
	if (p1.prerelease && p2.prerelease) {
		return p1.prerelease.localeCompare(p2.prerelease)
	}

	return 0
}

/**
 * Parses package version gate expressions like:
 * - "pinia >= 2.3.0"
 * - "pinia < 2.3.0"
 * - "@katlux/core ^0.4.0"
 * - "vue-router 4.5.0"
 * - "pinia@2.3.0"
 */
export function parsePackageGate(expr: string): IPackageVersionGate | null {
	const cleaned = expr.trim()
	const gateRegex = /^(@?[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)?)(?:@)?\s*(>=|>|<=|<|==|=|===|\^|~)?\s*(v?[0-9]+(?:\.[0-9]+)*(?:-[a-zA-Z0-9._-]+)?)$/
	const match = cleaned.match(gateRegex)
	if (!match) return null

	const packageName = match[1]
	let rawOp = match[2] || '>='
	if (rawOp === '==' || rawOp === '===') rawOp = '='
	const operator = rawOp as IPackageVersionGate['operator']
	const targetVersion = match[3].replace(/^v/, '')

	return {
		packageName,
		operator,
		targetVersion,
		status: 'blocked'
	}
}

/**
 * Evaluates whether a package version gate is 'blocked', 'ready' (to refactor), or 'uninstalled'.
 * Supports forward target syntax (pkg >= 2.3.0) and affected-version syntax (pkg < 2.3.0).
 */
export function evaluatePackageGate(
	gate: IPackageVersionGate,
	installedVersion?: string
): 'blocked' | 'ready' | 'uninstalled' {
	if (!installedVersion) {
		return 'uninstalled'
	}

	const cmp = compareSemver(installedVersion, gate.targetVersion)

	switch (gate.operator) {
		case '>=':
		case '=':
		case '^':
		case '~':
			return cmp >= 0 ? 'ready' : 'blocked'
		case '>':
			return cmp > 0 ? 'ready' : 'blocked'
		case '<':
			// Affected version syntax: workaround applies while installed < target, ready once installed >= target
			return cmp >= 0 ? 'ready' : 'blocked'
		case '<=':
			// Affected version syntax: workaround applies while installed <= target, ready once installed > target
			return cmp > 0 ? 'ready' : 'blocked'
		default:
			return cmp >= 0 ? 'ready' : 'blocked'
	}
}

/**
 * Resolves installed package version from <root>/node_modules/<pkg>/package.json
 * with fallback to <root>/package.json. Cached in RAM.
 */
export function resolveInstalledPackageVersion(
	root: string,
	packageName: string,
	cache?: Map<string, string>
): string | undefined {
	if (cache && cache.has(packageName)) {
		const cached = cache.get(packageName)
		return cached ? cached : undefined
	}

	let resolvedVersion: string | undefined

	// 1. Check <root>/node_modules/<packageName>/package.json
	try {
		const nmPkgPath = join(root, 'node_modules', packageName, 'package.json')
		if (existsSync(nmPkgPath)) {
			const raw = readFileSync(nmPkgPath, 'utf-8')
			const parsed = JSON.parse(raw)
			if (parsed.version && typeof parsed.version === 'string') {
				resolvedVersion = parsed.version.trim()
			}
		}
	} catch {
		// ignore
	}

	// 2. Fallback to <root>/package.json
	if (!resolvedVersion) {
		try {
			const rootPkgPath = join(root, 'package.json')
			if (existsSync(rootPkgPath)) {
				const raw = readFileSync(rootPkgPath, 'utf-8')
				const parsed = JSON.parse(raw)
				const deps = {
					...(parsed.dependencies || {}),
					...(parsed.devDependencies || {}),
					...(parsed.peerDependencies || {})
				}
				const spec = deps[packageName]
				if (spec && typeof spec === 'string') {
					resolvedVersion = spec.replace(/^[v^~=><\s]+/, '').trim()
				}
			}
		} catch {
			// ignore
		}
	}

	if (cache) {
		cache.set(packageName, resolvedVersion || '')
	}

	return resolvedVersion
}

/**
 * Extracts inline code annotations (@workaround, TODO, FIXME, HACK)
 * and markdown task package gates (- **Wait For Package**: ...).
 */
export function extractAnnotations(
	content: string,
	kind: TFileKind,
	relPath: string,
	root?: string,
	packageCache?: Map<string, string>
): IAnnotationFact[] {
	const annotations: IAnnotationFact[] = []
	const lines = content.split('\n')

	const isTaskFile =
		kind === 'todo' ||
		relPath.startsWith('todo/') ||
		relPath.includes('/todo/') ||
		relPath.startsWith('tasks/') ||
		relPath.includes('/tasks/')

	let fileTaskId: string | undefined
	if (isTaskFile) {
		const taskMatch = relPath.match(/\b([A-Z][A-Z0-9]{1,9}-\d+(?:-\d+)?)\b/)
		if (taskMatch && !NON_ISSUE_STANDARD_KEYS.has(taskMatch[1])) {
			fileTaskId = taskMatch[1]
		}
	}

	const ANNOTATION_REGEX = /(?:^|\s)(?:\/\/|#|<!--|\/\*|\*|(?<=^\s*)-)\s*(@?workaround\b|TODO\b|FIXME\b|HACK\b)(.*)$/i
	const TASK_MD_GATE_REGEX = /-\s*\*\*(?:Wait For Package|Blocked By Package)\*\*:\s*`?([^`\r\n]+)`?/i

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]
		const lineNumber = i + 1

		// 1. Check for markdown task package gates
		if (isTaskFile) {
			const mdMatch = line.match(TASK_MD_GATE_REGEX)
			if (mdMatch) {
				const gateExpr = mdMatch[1].trim()
				const gate = parsePackageGate(gateExpr)
				if (gate) {
					if (root) {
						const installed = resolveInstalledPackageVersion(root, gate.packageName, packageCache)
						gate.installedVersion = installed
						gate.status = evaluatePackageGate(gate, installed)
					}
					annotations.push({
						kind: 'workaround',
						line: lineNumber,
						message: redactCommentMessage(`Wait for package ${gateExpr}`),
						taskId: fileTaskId,
						packageGate: gate
					})
				}
				continue
			}
		}

		// 2. Check for standard code annotations
		const match = line.match(ANNOTATION_REGEX)
		if (!match) continue

		const rawKind = match[1].toLowerCase().replace(/^@/, '')
		const kindValue = (rawKind === 'workaround'
			? 'workaround'
			: rawKind === 'todo'
				? 'todo'
				: rawKind === 'fixme'
					? 'fixme'
					: 'hack') as IAnnotationFact['kind']

		let rest = match[2] || ''

		// Extract (pkg op ver) if present
		let packageGate: IPackageVersionGate | undefined
		const gateParenMatch = rest.match(/\(([^)]+)\)/)
		if (gateParenMatch) {
			const parsed = parsePackageGate(gateParenMatch[1])
			if (parsed) {
				packageGate = parsed
				if (root) {
					const installed = resolveInstalledPackageVersion(root, packageGate.packageName, packageCache)
					packageGate.installedVersion = installed
					packageGate.status = evaluatePackageGate(packageGate, installed)
				}
				rest = rest.replace(gateParenMatch[0], ' ')
			}
		}

		// Extract [KEY-123] or KEY-123 if present
		let taskId: string | undefined
		const taskMatch = rest.match(/\[?\b([A-Z][A-Z0-9]{1,9}-\d+(?:-\d+)?)\b\]?/)
		if (taskMatch && !NON_ISSUE_STANDARD_KEYS.has(taskMatch[1])) {
			taskId = taskMatch[1]
			rest = rest.replace(taskMatch[0], ' ')
		} else if (fileTaskId && isTaskFile) {
			taskId = fileTaskId
		}

		// Clean up message
		rest = rest.replace(/^[:\-\s]+/, '')
		rest = rest.replace(/(?:-->|\*\/|\*|\s)+$/, '')

		let message = rest.trim()
		if (!message) {
			message = packageGate ? `${packageGate.packageName} ${packageGate.operator} ${packageGate.targetVersion}` : kindValue
		}

		message = redactCommentMessage(message)

		annotations.push({
			kind: kindValue,
			line: lineNumber,
			message,
			taskId,
			packageGate
		})
	}

	return annotations
}

