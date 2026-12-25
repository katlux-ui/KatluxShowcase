/**
 * Framework-agnostic test suite & Gherkin BDD analyzer (Layer 1 & Layer 2).
 * Extracts describe/it/test blocks, Gherkin Feature/Scenario/Step blocks,
 * Given/When/Then step definitions, test-to-source edges, and BDD step matching.
 */

import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { safeJsonParse } from '../../utils/safeJson.js'
import { findBalancedClose, maskCommentsAndLiterals } from './typeAnalyzer/masking.js'
import type {
	IBddFeatureFact,
	IBddScenarioFact,
	IBddStepDefinitionFact,
	TBddStepKeyword,
	IBddStepMatchedDefinition,
	IBddStepUsage,
	IFileRecord,
	IProjectGraph,
	ITestBlockFact,
	ITestFileFact,
	IUnmatchedBddStep,
	IWorkspaceTestSummary,
	TTestKind,
	TTestRunner
} from '@katlux/mcp-core/types'

const RUNNER_PACKAGES: Array<{ pkg: string; runner: TTestRunner }> = [
	{ pkg: 'playwright-bdd', runner: 'playwright-bdd' },
	{ pkg: '@playwright/test', runner: 'playwright' },
	{ pkg: 'vitest', runner: 'vitest' },
	{ pkg: 'jest', runner: 'jest' },
	{ pkg: '@cucumber/cucumber', runner: 'cucumber' },
	{ pkg: 'cypress', runner: 'cypress' }
]

const NON_SOURCE_TEST_KINDS = new Set([
	'test',
	'todo',
	'config',
	'type-declaration',
	'sql',
	'prisma'
])

function buildLineStarts(text: string): number[] {
	const starts = [0]
	for (let i = 0; i < text.length; i++) {
		if (text.charCodeAt(i) === 10) {
			starts.push(i + 1)
		}
	}
	return starts
}

function offsetToLine(lineStarts: number[], offset: number): number {
	let low = 0
	let high = lineStarts.length - 1
	while (low <= high) {
		const mid = (low + high) >> 1
		if (lineStarts[mid] <= offset) {
			low = mid + 1
		} else {
			high = mid - 1
		}
	}
	return high + 1
}

function parseLeadingLiteral(slice: string):
	| { kind: 'string'; value: string; endOffset: number }
	| { kind: 'regex'; value: string; flags: string; endOffset: number }
	| null {
	let i = 0
	while (i < slice.length && /\s/.test(slice[i])) i++
	if (i >= slice.length) return null

	const first = slice[i]
	if (first === "'" || first === '"' || first === '`') {
		const quote = first
		i++
		let out = ''
		while (i < slice.length) {
			const ch = slice[i]
			if (ch === '\\' && i + 1 < slice.length) {
				const next = slice[i + 1]
				if (next === quote || next === '\\') {
					out += next
				} else if (next === 'n') {
					out += '\n'
				} else if (next === 't') {
					out += '\t'
				} else {
					out += next
				}
				i += 2
				continue
			}
			if (ch === quote) {
				return { kind: 'string', value: out, endOffset: i + 1 }
			}
			out += ch
			i++
		}
		return null
	}

	if (first === '/') {
		i++
		let pattern = ''
		let inClass = false
		while (i < slice.length && slice[i] !== '\n') {
			const ch = slice[i]
			if (ch === '\\' && i + 1 < slice.length) {
				pattern += ch + slice[i + 1]
				i += 2
				continue
			}
			if (ch === '[') inClass = true
			else if (ch === ']') inClass = false
			else if (ch === '/' && !inClass) {
				i++
				let flags = ''
				while (i < slice.length && /[a-z]/i.test(slice[i])) {
					flags += slice[i]
					i++
				}
				return { kind: 'regex', value: pattern, flags, endOffset: i }
			}
			pattern += ch
			i++
		}
	}

	return null
}

function extractCallbackParams(rawAfterPattern: string): string[] {
	const fnMatch = rawAfterPattern.match(/(?:async\s+)?(?:function\s*\(([^)]*)\)|\(([^)]*)\)\s*=>)/)
	const paramStr = fnMatch ? (fnMatch[1] ?? fnMatch[2] ?? '') : ''
	if (!paramStr.trim()) return []

	const params: string[] = []
	let depth = 0
	let current = ''
	for (const ch of paramStr) {
		if (ch === '{' || ch === '[' || ch === '(' || ch === '<') depth++
		else if (ch === '}' || ch === ']' || ch === ')' || ch === '>') depth = Math.max(0, depth - 1)
		if (ch === ',' && depth === 0) {
			const trimmed = current.trim()
			if (trimmed) params.push(trimmed)
			current = ''
		} else {
			current += ch
		}
	}
	if (current.trim()) params.push(current.trim())

	// Omit Playwright's destructured fixture bag `{ page }` so parameter signatures stay focused on step args
	return params.filter(p => !/^\{[^}]*\}(?:\s*:.*)?$/.test(p))
}

/**
 * Detects configured test runners from the workspace's root package.json.
 */
export function detectWorkspaceTestRunners(
	root?: string,
	packageCache?: Map<string, string>
): TTestRunner[] {
	if (!root) return []
	const cacheKey = '__testRunners__'
	if (packageCache && packageCache.has(cacheKey)) {
		const raw = packageCache.get(cacheKey)!
		return raw ? (raw.split(',') as TTestRunner[]) : []
	}

	const detected: TTestRunner[] = []
	try {
		const pkgPath = join(root, 'package.json')
		if (existsSync(pkgPath)) {
			const parsed = safeJsonParse<{
				dependencies?: Record<string, string>
				devDependencies?: Record<string, string>
				peerDependencies?: Record<string, string>
			}>(readFileSync(pkgPath, 'utf-8'))
			const allDeps = {
				...(parsed.dependencies || {}),
				...(parsed.devDependencies || {}),
				...(parsed.peerDependencies || {})
			}
			for (const entry of RUNNER_PACKAGES) {
				if (allDeps[entry.pkg]) {
					detected.push(entry.runner)
				}
			}
		}
	} catch {
		// ignore malformed package.json
	}

	if (packageCache) {
		packageCache.set(cacheKey, detected.join(','))
	}
	return detected
}

/**
 * Classifies a test file into testKind and runner without spawning external processes.
 */
export function classifyTestFile(
	relPath: string,
	content: string,
	workspaceRunners: TTestRunner[] = []
): { testKind: TTestKind; runner: TTestRunner } {
	const norm = relPath.replace(/\\/g, '/').toLowerCase()

	if (norm.endsWith('.feature')) {
		const runner: TTestRunner = workspaceRunners.includes('playwright-bdd')
			? 'playwright-bdd'
			: workspaceRunners.includes('cucumber')
				? 'cucumber'
				: 'unknown'
		return { testKind: 'bdd', runner }
	}

	if (/\.steps\.(?:ts|js|mjs)$/i.test(norm)) {
		let runner: TTestRunner = 'unknown'
		if (content.includes('playwright-bdd') || content.includes('createBdd')) {
			runner = 'playwright-bdd'
		} else if (content.includes('@cucumber/cucumber')) {
			runner = 'cucumber'
		} else if (workspaceRunners.includes('playwright-bdd')) {
			runner = 'playwright-bdd'
		} else if (workspaceRunners.includes('cucumber')) {
			runner = 'cucumber'
		}
		return { testKind: 'bdd-steps', runner }
	}

	const isE2ePath =
		norm.startsWith('e2e/') ||
		norm.includes('/e2e/') ||
		norm.includes('/playwright/') ||
		norm.includes('/cypress/') ||
		/\.(?:e2e|cy)\.(?:spec|test)\./i.test(norm)

	const usesPlaywright = /@playwright\/test/.test(content)
	const usesCypress = /\bcy\.(?:visit|get|contains|intercept)\s*\(/.test(content) || /from\s+['"]cypress['"]/.test(content)

	if (isE2ePath || usesPlaywright || usesCypress) {
		let runner: TTestRunner = 'unknown'
		if (usesPlaywright) runner = 'playwright'
		else if (usesCypress) runner = 'cypress'
		else if (workspaceRunners.includes('playwright')) runner = 'playwright'
		else if (workspaceRunners.includes('cypress')) runner = 'cypress'
		return { testKind: 'e2e', runner }
	}

	let runner: TTestRunner = 'unknown'
	if (/from\s+['"]vitest['"]/.test(content) || /\bvi\.(?:fn|mock|spyOn)\b/.test(content)) {
		runner = 'vitest'
	} else if (/from\s+['"]@jest\/globals['"]/.test(content) || /\bjest\.(?:fn|mock|spyOn)\b/.test(content)) {
		runner = 'jest'
	} else if (workspaceRunners.includes('vitest')) {
		runner = 'vitest'
	} else if (workspaceRunners.includes('jest')) {
		runner = 'jest'
	}

	return { testKind: 'unit', runner }
}

/**
 * Extracts nested describe/it/test blocks with 1-based [lineStart, lineEnd] ranges.
 */
export function extractTestBlocks(content: string): ITestBlockFact[] {
	if (!/\b(?:describe|it|test)\b/.test(content)) return []

	const masked = maskCommentsAndLiterals(content)
	const lineStarts = buildLineStarts(content)

	interface IRawBlock {
		node: ITestBlockFact
		startOffset: number
		endOffset: number
	}

	const rawBlocks: IRawBlock[] = []
	const callPattern = /(?:^|[^\w$.])(describe|it|test)(?:\.(only|skip|todo|fails|concurrent|sequential|each))?\s*\(/g
	let match: RegExpExecArray | null

	while ((match = callPattern.exec(masked)) !== null) {
		const keyword = match[1] as 'describe' | 'it' | 'test'
		const modRaw = match[2]
		const modifier =
			modRaw === 'only' || modRaw === 'skip' || modRaw === 'todo' || modRaw === 'each'
				? modRaw
				: undefined
		const kwStart = match.index + match[0].indexOf(keyword)
		let argsOpen = match.index + match[0].length - 1

		if (modRaw === 'each') {
			const eachClose = findBalancedClose(masked, argsOpen, '(', ')')
			if (eachClose === -1) continue
			let j = eachClose + 1
			while (j < masked.length && /\s/.test(masked[j])) j++
			if (masked[j] !== '(') continue
			argsOpen = j
		}

		const argsClose = findBalancedClose(masked, argsOpen, '(', ')')
		if (argsClose === -1) continue

		const rawArgs = content.slice(argsOpen + 1, argsClose)
		const parsedTitle = parseLeadingLiteral(rawArgs)
		let title = parsedTitle?.value?.trim() || ''
		if (!title) {
			const firstArg = rawArgs.split(',')[0]?.trim()
			title = firstArg ? firstArg.slice(0, 60) : '<unnamed>'
		}

		const lineStart = offsetToLine(lineStarts, kwStart)
		const lineEnd = offsetToLine(lineStarts, argsClose)

		rawBlocks.push({
			node: {
				kind: keyword,
				title,
				lineStart,
				lineEnd,
				...(modifier ? { modifier } : {})
			},
			startOffset: kwStart,
			endOffset: argsClose
		})
	}

	rawBlocks.sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset)

	const roots: ITestBlockFact[] = []
	const stack: IRawBlock[] = []

	for (const item of rawBlocks) {
		while (stack.length > 0 && item.startOffset > stack[stack.length - 1].endOffset) {
			stack.pop()
		}
		if (stack.length > 0) {
			const parent = stack[stack.length - 1].node
			item.node.parentTitle = parent.title
			if (!parent.children) parent.children = []
			parent.children.push(item.node)
		} else {
			roots.push(item.node)
		}
		if (item.node.kind === 'describe') {
			stack.push(item)
		}
	}

	return roots
}

/**
 * Extracts Feature, Background, Scenario, Scenario Outline, @tags, and Given/When/Then steps from a .feature file.
 */
export function extractFeatureFacts(content: string): IBddFeatureFact | undefined {
	const lines = content.split(/\r?\n/)
	let feature: IBddFeatureFact | undefined
	let currentScenario: IBddScenarioFact | undefined
	let pendingTags: string[] = []
	let lastPrimaryKeyword: 'Given' | 'When' | 'Then' = 'Given'
	let inDocString = false

	const finalizeScenario = (endLine: number) => {
		if (currentScenario) {
			currentScenario.lineEnd = Math.max(currentScenario.lineStart, endLine)
			currentScenario = undefined
		}
	}

	let lastNonEmptyLine = 1

	for (let i = 0; i < lines.length; i++) {
		const lineNum = i + 1
		const raw = lines[i]
		const trimmed = raw.trim()

		if (!trimmed) continue

		if (trimmed.startsWith('"""') || trimmed.startsWith('```')) {
			inDocString = !inDocString
			lastNonEmptyLine = lineNum
			continue
		}
		if (inDocString) {
			lastNonEmptyLine = lineNum
			continue
		}

		if (trimmed.startsWith('#')) continue

		if (trimmed.startsWith('@')) {
			const tags = trimmed.split(/\s+/).filter(t => t.startsWith('@'))
			pendingTags.push(...tags)
			continue
		}

		const featureMatch = trimmed.match(/^Feature:\s*(.*)$/i)
		if (featureMatch) {
			feature = {
				title: featureMatch[1].trim() || 'Untitled Feature',
				lineStart: lineNum,
				lineEnd: lineNum,
				tags: pendingTags,
				scenarios: []
			}
			pendingTags = []
			lastNonEmptyLine = lineNum
			continue
		}

		const scenarioMatch = trimmed.match(/^(Background|Scenario Outline|Scenario Template|Scenario):\s*(.*)$/i)
		if (scenarioMatch) {
			finalizeScenario(lastNonEmptyLine)
			if (!feature) {
				feature = {
					title: 'Untitled Feature',
					lineStart: lineNum,
					lineEnd: lineNum,
					tags: [],
					scenarios: []
				}
			}
			const rawKind = scenarioMatch[1].toLowerCase()
			const kind: IBddScenarioFact['kind'] =
				rawKind === 'background'
					? 'background'
					: rawKind.startsWith('scenario outline') || rawKind.startsWith('scenario template')
						? 'scenario-outline'
						: 'scenario'
			currentScenario = {
				kind,
				title: scenarioMatch[2].trim() || (kind === 'background' ? 'Background' : 'Untitled Scenario'),
				lineStart: lineNum,
				lineEnd: lineNum,
				tags: pendingTags,
				steps: []
			}
			pendingTags = []
			lastPrimaryKeyword = 'Given'
			feature.scenarios.push(currentScenario)
			lastNonEmptyLine = lineNum
			continue
		}

		if (/^(?:Examples|Rule):/i.test(trimmed)) {
			pendingTags = []
			lastNonEmptyLine = lineNum
			continue
		}

		if (trimmed.startsWith('|')) {
			lastNonEmptyLine = lineNum
			continue
		}

		const stepMatch = trimmed.match(/^(Given|When|Then|And|But)\b\s+(.+)$/)
		if (stepMatch && currentScenario) {
			const keyword = stepMatch[1] as TBddStepKeyword
			if (keyword === 'Given' || keyword === 'When' || keyword === 'Then') {
				lastPrimaryKeyword = keyword
			}
			const step: IBddStepUsage = {
				keyword,
				resolvedKeyword: lastPrimaryKeyword,
				text: stepMatch[2].trim(),
				line: lineNum
			}
			currentScenario.steps.push(step)
			lastNonEmptyLine = lineNum
			continue
		}

		lastNonEmptyLine = lineNum
	}

	finalizeScenario(lastNonEmptyLine)
	if (feature) {
		feature.lineEnd = Math.max(feature.lineStart, lastNonEmptyLine)
	}
	return feature
}

function extractBodyReferences(bodySlice: string): {
	referencedRoutes: string[]
	referencedComponents: string[]
} {
	const routes = new Set<string>()
	const components = new Set<string>()

	const routeCallRegex = /\b(?:goto|visit|navigateTo|toHaveURL|\$?fetch)\s*\(\s*(?:['"`]([^'"`]+)['"`]|\/([^/\s)]+(?:\/[^/\s)]+)*)\/)/g
	let rm: RegExpExecArray | null
	while ((rm = routeCallRegex.exec(bodySlice)) !== null) {
		const rawRoute = (rm[1] || `/${rm[2] || ''}`).trim()
		if (rawRoute.startsWith('/')) {
			routes.add(rawRoute.split('?')[0])
		}
	}

	const mountRegex = /\b(?:mount|shallowMount|render)\s*\(\s*([A-Z][a-zA-Z0-9_]*)/g
	let mm: RegExpExecArray | null
	while ((mm = mountRegex.exec(bodySlice)) !== null) {
		components.add(mm[1])
	}

	const katluxOrClassCompRegex = /(?:\.(K[A-Z][a-zA-Z0-9_]*)\b|<(K[A-Z][a-zA-Z0-9_]*)\b)/g
	let km: RegExpExecArray | null
	while ((km = katluxOrClassCompRegex.exec(bodySlice)) !== null) {
		components.add(km[1] || km[2])
	}

	return {
		referencedRoutes: Array.from(routes),
		referencedComponents: Array.from(components)
	}
}

/**
 * Extracts Given/When/Then/defineStep/Step definitions from *.steps.{ts,js,mjs} files.
 */
export function extractStepDefinitions(content: string): IBddStepDefinitionFact[] {
	if (!/\b(?:Given|When|Then|defineStep|Step)\s*\(/.test(content)) return []

	const masked = maskCommentsAndLiterals(content)
	const lineStarts = buildLineStarts(content)
	const definitions: IBddStepDefinitionFact[] = []

	const stepRegex = /(?:^|[^\w$.])(Given|When|Then|defineStep|Step)\s*\(/g
	let match: RegExpExecArray | null

	while ((match = stepRegex.exec(masked)) !== null) {
		const rawKw = match[1]
		const keyword: IBddStepDefinitionFact['keyword'] =
			rawKw === 'Given' || rawKw === 'When' || rawKw === 'Then' ? rawKw : 'Step'
		const kwOffset = match.index + match[0].indexOf(rawKw)
		const openParen = match.index + match[0].length - 1
		const closeParen = findBalancedClose(masked, openParen, '(', ')')
		if (closeParen === -1) continue

		const rawArgs = content.slice(openParen + 1, closeParen)
		const parsed = parseLeadingLiteral(rawArgs)
		if (!parsed) continue

		const afterPattern = rawArgs.slice(parsed.endOffset)
		const parameters = extractCallbackParams(afterPattern)
		const { referencedRoutes, referencedComponents } = extractBodyReferences(afterPattern)

		definitions.push({
			keyword,
			pattern: parsed.value,
			isRegex: parsed.kind === 'regex',
			...(parsed.kind === 'regex' && parsed.flags ? { regexFlags: parsed.flags } : {}),
			parameters,
			lineStart: offsetToLine(lineStarts, kwOffset),
			lineEnd: offsetToLine(lineStarts, closeParen),
			...(referencedRoutes.length > 0 ? { referencedRoutes } : {}),
			...(referencedComponents.length > 0 ? { referencedComponents } : {})
		})
	}

	return definitions
}

function escapeRegexChars(str: string): string {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const MAX_STEP_REGEX_LENGTH = 512
const MAX_STEP_TEXT_LENGTH = 1024
const MAX_CUCUMBER_PLACEHOLDERS = 16
const MAX_CUCUMBER_ANONYMOUS_PLACEHOLDERS = 4
const MAX_STEP_REGEX_GROUP_DEPTH = 8
const MAX_STEP_REGEX_QUANTIFIERS = 20

/**
 * Static ReDoS safety check for untrusted BDD step-definition regular expressions.
 * Rejects patterns with nested quantifiers, quantified alternations, backreferences,
 * lookarounds inside quantified groups, excessive nesting, or huge repetition bounds.
 */
export function isSafeStepRegex(pattern: string): boolean {
	if (!pattern || pattern.length > MAX_STEP_REGEX_LENGTH) {
		return false
	}

	const groupStack: Array<{ hasQuantifier: boolean; hasAlternation: boolean; hasLookaround: boolean }> = []
	let inCharClass = false
	let totalQuantifiers = 0

	type TAtomKind = 'wildcard' | 'charclass' | 'group' | 'escape' | 'literal' | 'none'
	interface IAtom {
		kind: TAtomKind
		value: string
	}

	const atomsMayOverlap = (a: IAtom, b: IAtom): boolean => {
		if (a.kind === 'none' || b.kind === 'none') return false
		if (a.kind === 'wildcard' || b.kind === 'wildcard') return true
		if (a.kind === 'group' || b.kind === 'group') return true
		if (a.kind === 'charclass' || b.kind === 'charclass') return true
		if (a.kind === 'literal' && b.kind === 'literal') return a.value === b.value
		if (a.kind === 'escape' && b.kind === 'escape') {
			if (a.value === b.value) return true
			const wordSet = new Set(['w', 'd'])
			if (wordSet.has(a.value) && wordSet.has(b.value)) return true
			const negClasses = new Set(['D', 'W', 'S'])
			if (negClasses.has(a.value) || negClasses.has(b.value)) return true
			return false
		}
		// One literal and one escape class: conservatively flag overlap for broad escapes
		const esc = a.kind === 'escape' ? a.value : b.value
		const lit = a.kind === 'literal' ? a.value : b.value
		if (esc === 'w') return /[A-Za-z0-9_]/.test(lit)
		if (esc === 'd') return /[0-9]/.test(lit)
		if (esc === 's') return /\s/.test(lit)
		if (esc === 'W') return !/[A-Za-z0-9_]/.test(lit)
		if (esc === 'D') return !/[0-9]/.test(lit)
		if (esc === 'S') return !/\s/.test(lit)
		return esc === lit
	}

	let prevUnboundedAtom: IAtom | null = null

	const readQuantifierAt = (idx: number): { endIdx: number; isUnbounded: boolean; isOptional: boolean; valid: boolean } | null => {
		const ch = pattern[idx]
		if (ch === '*') {
			const endIdx = pattern[idx + 1] === '?' ? idx + 2 : idx + 1
			return { endIdx, isUnbounded: true, isOptional: true, valid: true }
		}
		if (ch === '+') {
			const endIdx = pattern[idx + 1] === '?' ? idx + 2 : idx + 1
			return { endIdx, isUnbounded: true, isOptional: false, valid: true }
		}
		if (ch === '?') {
			const endIdx = pattern[idx + 1] === '?' ? idx + 2 : idx + 1
			return { endIdx, isUnbounded: false, isOptional: true, valid: true }
		}
		if (ch === '{') {
			const m = /^\{\s*(\d+)\s*(?:,\s*(\d*)\s*)?\}/.exec(pattern.slice(idx))
			if (!m) return null
			const min = Number(m[1])
			const max = m[2] === undefined ? min : m[2] === '' ? Infinity : Number(m[2])
			if (min > 100 || (Number.isFinite(max) && max > 500)) {
				return { endIdx: idx + m[0].length, isUnbounded: true, isOptional: min === 0, valid: false }
			}
			const after = idx + m[0].length
			const endIdx = pattern[after] === '?' ? after + 1 : after
			return { endIdx, isUnbounded: !Number.isFinite(max) || max > 1, isOptional: min === 0, valid: true }
		}
		return null
	}

	const consumeAtom = (atom: IAtom, nextIdx: number): number | false => {
		const quant = readQuantifierAt(nextIdx)
		if (quant) {
			if (!quant.valid) return false
			totalQuantifiers++
			if (totalQuantifiers > MAX_STEP_REGEX_QUANTIFIERS) return false
			if (quant.isUnbounded) {
				if (groupStack.length > 0) {
					groupStack[groupStack.length - 1].hasQuantifier = true
				}
				if (prevUnboundedAtom !== null && atomsMayOverlap(prevUnboundedAtom, atom)) {
					return false
				}
				prevUnboundedAtom = atom
			} else if (!quant.isOptional) {
				prevUnboundedAtom = null
			}
			return quant.endIdx
		}
		prevUnboundedAtom = null
		return nextIdx
	}

	let i = 0
	while (i < pattern.length) {
		const ch = pattern[i]

		if (ch === '\\') {
			const next = pattern[i + 1]
			if (!inCharClass && next) {
				if ((next >= '1' && next <= '9') || next === 'k') {
					return false
				}
				const isEscapeClass = next === 'w' || next === 'W' || next === 'd' || next === 'D' || next === 's' || next === 'S'
				const isAnchorEscape = next === 'b' || next === 'B'
				if (isAnchorEscape) {
					i += 2
					continue
				}
				const atom: IAtom = isEscapeClass
					? { kind: 'escape', value: next }
					: { kind: 'literal', value: next }
				const nextIdx = consumeAtom(atom, i + 2)
				if (nextIdx === false) return false
				i = nextIdx
				continue
			}
			i += 2
			continue
		}

		if (inCharClass) {
			if (ch === ']') {
				inCharClass = false
				const nextIdx = consumeAtom({ kind: 'charclass', value: '[]' }, i + 1)
				if (nextIdx === false) return false
				i = nextIdx
				continue
			}
			i++
			continue
		}

		if (ch === '[') {
			inCharClass = true
			i++
			continue
		}

		if (ch === '(') {
			if (groupStack.length >= MAX_STEP_REGEX_GROUP_DEPTH) {
				return false
			}
			let isLookaround = false
			if (pattern[i + 1] === '?') {
				const la = pattern.slice(i + 2, i + 4)
				if (la.startsWith('=') || la.startsWith('!') || la === '<=' || la === '<!') {
					isLookaround = true
				}
			}
			groupStack.push({ hasQuantifier: false, hasAlternation: false, hasLookaround: isLookaround })
			i++
			prevUnboundedAtom = null
			continue
		}

		if (ch === ')') {
			const closed = groupStack.pop()
			const quant = readQuantifierAt(i + 1)
			if (quant) {
				if (!quant.valid) return false
				totalQuantifiers++
				if (totalQuantifiers > MAX_STEP_REGEX_QUANTIFIERS) return false
				if (
					closed &&
					quant.isUnbounded &&
					(closed.hasQuantifier || closed.hasAlternation || closed.hasLookaround)
				) {
					return false
				}
				if (quant.isUnbounded && prevUnboundedAtom !== null) {
					return false
				}
				if (groupStack.length > 0) {
					const parent = groupStack[groupStack.length - 1]
					parent.hasQuantifier = true
					if (closed?.hasAlternation) parent.hasAlternation = true
					if (closed?.hasLookaround) parent.hasLookaround = true
				}
				if (quant.isUnbounded) {
					prevUnboundedAtom = { kind: 'group', value: '()' }
				} else if (!quant.isOptional) {
					prevUnboundedAtom = null
				}
				i = quant.endIdx
				continue
			}
			if (closed && groupStack.length > 0) {
				const parent = groupStack[groupStack.length - 1]
				if (closed.hasQuantifier) parent.hasQuantifier = true
				if (closed.hasAlternation) parent.hasAlternation = true
				if (closed.hasLookaround) parent.hasLookaround = true
			}
			i++
			prevUnboundedAtom = null
			continue
		}

		if (ch === '|') {
			if (groupStack.length > 0) {
				groupStack[groupStack.length - 1].hasAlternation = true
			}
			i++
			prevUnboundedAtom = null
			continue
		}

		if (ch === '^' || ch === '$') {
			i++
			prevUnboundedAtom = null
			continue
		}

		const atom: IAtom = ch === '.' ? { kind: 'wildcard', value: '.' } : { kind: 'literal', value: ch }
		const nextIdx = consumeAtom(atom, i + 1)
		if (nextIdx === false) return false
		i = nextIdx
	}

	return true
}

/**
 * Compiles a Cucumber expression (supporting {string}, {int}, {float}, {word}, {}, optional (text),
 * word1/word2 alternatives, and Scenario Outline <param> placeholders) into a bounded RegExp.
 */
export function compileCucumberPattern(pattern: string): RegExp {
	if (pattern.length > MAX_STEP_REGEX_LENGTH) {
		throw new Error(`Cucumber pattern exceeds max length (${MAX_STEP_REGEX_LENGTH}).`)
	}

	const normalizedPattern = pattern.replace(/(?:\{\}){2,}/g, '{}')
	const tokens: string[] = []
	const placeholderRegex = /\{(string|int|float|word|)\}/g
	let tokenized = ''
	let lastIndex = 0
	let anonymousCount = 0
	let m: RegExpExecArray | null

	while ((m = placeholderRegex.exec(normalizedPattern)) !== null) {
		if (tokens.length >= MAX_CUCUMBER_PLACEHOLDERS) {
			throw new Error(`Cucumber pattern exceeds max placeholders (${MAX_CUCUMBER_PLACEHOLDERS}).`)
		}
		tokenized += normalizedPattern.slice(lastIndex, m.index)
		const kind = m[1]
		let rx = '(?:.{1,200}?)'
		if (kind === '') {
			anonymousCount++
			if (anonymousCount > MAX_CUCUMBER_ANONYMOUS_PLACEHOLDERS) {
				throw new Error(
					`Cucumber pattern exceeds max anonymous placeholders (${MAX_CUCUMBER_ANONYMOUS_PLACEHOLDERS}).`
				)
			}
		} else if (kind === 'string') rx = '(?:"[^"]{0,200}"|\'[^\']{0,200}\'|<[^>]{1,100}>)'
		else if (kind === 'int') rx = '(?:-?\\d{1,32}|<[^>]{1,100}>)'
		else if (kind === 'float') rx = '(?:-?\\d{1,32}(?:\\.\\d{1,32})?|<[^>]{1,100}>)'
		else if (kind === 'word') rx = '(?:\\S{1,200}|<[^>]{1,100}>)'
		const idx = tokens.push(rx) - 1
		tokenized += `__CUCUMBER_TOK_${idx}__`
		lastIndex = m.index + m[0].length
	}
	tokenized += normalizedPattern.slice(lastIndex)

	// Handle Cucumber optional `(text)` and `word1/word2` alternatives before escaping
	const optTokens: string[] = []
	tokenized = tokenized.replace(/\(([^()]{1,64})\)/g, (full, inner) => {
		if (optTokens.length >= 10) return full
		const idx = optTokens.push(`(?:${escapeRegexChars(inner)})?`) - 1
		return `__CUCUMBER_OPT_${idx}__`
	})

	const altTokens: string[] = []
	tokenized = tokenized.replace(/(?<=^|\s)([A-Za-z0-9_-]{1,32}(?:\/[A-Za-z0-9_-]{1,32}){1,8})(?=\s|$)/g, (full, group: string) => {
		if (altTokens.length >= 10) return full
		const alts = group.split('/').map(escapeRegexChars).join('|')
		const idx = altTokens.push(`(?:${alts})`) - 1
		return `__CUCUMBER_ALT_${idx}__`
	})

	let escaped = escapeRegexChars(tokenized)
	escaped = escaped.replace(/__CUCUMBER_TOK_(\d+)__/g, (_, i) => tokens[Number(i)])
	escaped = escaped.replace(/__CUCUMBER_OPT_(\d+)__/g, (_, i) => optTokens[Number(i)])
	escaped = escaped.replace(/__CUCUMBER_ALT_(\d+)__/g, (_, i) => altTokens[Number(i)])

	return new RegExp(`^${escaped.trim()}$`)
}

export function doesStepDefinitionMatchText(def: IBddStepDefinitionFact, stepText: string): boolean {
	const cleaned = stepText.trim()
	if (cleaned.length > MAX_STEP_TEXT_LENGTH || def.pattern.length > MAX_STEP_REGEX_LENGTH) {
		return def.pattern === cleaned
	}
	if (def.isRegex) {
		if (!isSafeStepRegex(def.pattern)) {
			return false
		}
		try {
			const rx = new RegExp(def.pattern, def.regexFlags || '')
			return rx.test(cleaned)
		} catch {
			return false
		}
	}
	try {
		return compileCucumberPattern(def.pattern).test(cleaned)
	} catch {
		return def.pattern === cleaned
	}
}

export function matchBddStep(
	step: IBddStepUsage,
	definitions: Array<IBddStepDefinitionFact & { filePath: string }>
): IBddStepMatchedDefinition | undefined {
	// Prefer exact keyword match (or 'Step' / defineStep), then fall back to cross-keyword (playwright-bdd / Cucumber shared pool)
	let fallbackMatch: IBddStepMatchedDefinition | undefined

	for (const def of definitions) {
		if (!doesStepDefinitionMatchText(def, step.text)) continue
		const candidate: IBddStepMatchedDefinition = {
			filePath: def.filePath,
			lineStart: def.lineStart,
			lineEnd: def.lineEnd,
			keyword: def.keyword,
			pattern: def.pattern
		}
		if (def.keyword === step.resolvedKeyword || def.keyword === 'Step') {
			return candidate
		}
		if (!fallbackMatch) {
			fallbackMatch = candidate
		}
	}

	return fallbackMatch
}

/**
 * Extracts Layer 1 facts for any test, e2e, .feature, or *.steps.* file.
 */
export function analyzeTestFile(
	relPath: string,
	content: string,
	root?: string,
	packageCache?: Map<string, string>,
	options?: { deadlineMs?: number }
): ITestFileFact {
	const deadlineMs = options?.deadlineMs
	const workspaceRunners = detectWorkspaceTestRunners(root, packageCache)
	const { testKind, runner } = classifyTestFile(relPath, content, workspaceRunners)

	if (deadlineMs !== undefined && Date.now() >= deadlineMs) {
		return { testKind, runner }
	}

	if (testKind === 'bdd') {
		return {
			testKind,
			runner,
			feature: extractFeatureFacts(content)
		}
	}

	if (testKind === 'bdd-steps') {
		const stepDefinitions = extractStepDefinitions(content)
		const refs = extractBodyReferences(content)
		return {
			testKind,
			runner,
			stepDefinitions,
			...(refs.referencedComponents.length > 0 ? { mountedComponents: refs.referencedComponents } : {}),
			...(refs.referencedRoutes.length > 0 ? { visitedRoutes: refs.referencedRoutes } : {})
		}
	}

	const blocks = extractTestBlocks(content)
	const refs = extractBodyReferences(content)
	return {
		testKind,
		runner,
		...(blocks.length > 0 ? { blocks } : {}),
		...(refs.referencedComponents.length > 0 ? { mountedComponents: refs.referencedComponents } : {}),
		...(refs.referencedRoutes.length > 0 ? { visitedRoutes: refs.referencedRoutes } : {})
	}
}

function findMatchingRouteFile(files: Map<string, IFileRecord>, routeUrl: string): string | undefined {
	const clean = routeUrl.split('?')[0].replace(/\/+$/, '') || '/'
	for (const [candPath, candRec] of files.entries()) {
		if (candRec.facts.kind === 'test' || candRec.facts.kind === 'todo') continue
		if (candRec.facts.kind === 'vue-page') {
			const pagePath = candPath
				.replace(/^.*\/pages\//, '/')
				.replace(/^pages\//, '/')
				.replace(/\/index\.vue$/i, '')
				.replace(/\.vue$/i, '') || '/'
			if (pagePath === clean) return candPath
		}
		if (candRec.facts.routes?.some(r => r.path === clean)) {
			return candPath
		}
	}
	return undefined
}

function findMatchingComponentFile(files: Map<string, IFileRecord>, compName: string): string | undefined {
	for (const [candPath, candRec] of files.entries()) {
		if (candRec.facts.kind === 'test' || candRec.facts.kind === 'todo') continue
		if (candPath === `${compName}.vue` || candPath.endsWith(`/${compName}.vue`)) {
			return candPath
		}
	}
	return undefined
}

function findColocatedSiblingFiles(files: Map<string, IFileRecord>, testPath: string): string[] {
	const dir = dirname(testPath)
	const testStem = basename(testPath).replace(/\.(?:spec|test)\.(?:ts|js|mjs)$/i, '').toLowerCase()
	if (!testStem || testStem === basename(testPath).toLowerCase()) return []

	const matches: string[] = []
	for (const [candPath, candRec] of files.entries()) {
		if (candRec.facts.kind === 'test' || candRec.facts.kind === 'todo') continue
		const candDir = dirname(candPath)
		const isSiblingDir =
			candDir === dir ||
			dir === `${candDir}/__tests__` ||
			(candDir === '.' && dir === '__tests__')
		if (!isSiblingDir) continue

		const candStem = basename(candPath).replace(/\.(?:vue|ts|js|mjs)$/i, '').toLowerCase()
		if (candStem === testStem || testStem.startsWith(`${candStem}.`)) {
			matches.push(candPath)
		}
	}
	return matches
}

/**
 * Wires test ↔ step ↔ source edges in ProjectGraph for a bounded set of files
 * and resolves BDD scenario steps against all indexed step definitions.
 */
export function linkTestAndBddEdgesForFiles(
	targetFiles: Set<string>,
	files: Map<string, IFileRecord>,
	graph: IProjectGraph
): void {
	const allStepDefs: Array<IBddStepDefinitionFact & { filePath: string }> = []
	let hasTargetFeature = false

	for (const [relPath, rec] of files.entries()) {
		if (rec.facts.kind !== 'test' || !rec.facts.test) continue
		const testFact = rec.facts.test

		if (testFact.stepDefinitions) {
			for (const def of testFact.stepDefinitions) {
				allStepDefs.push({ ...def, filePath: relPath })
			}
		}
		if (targetFiles.has(relPath) && testFact.feature) {
			hasTargetFeature = true
		}

		if (!targetFiles.has(relPath)) continue

		if (testFact.testKind === 'unit' || testFact.testKind === 'e2e') {
			for (const sibling of findColocatedSiblingFiles(files, relPath)) {
				graph.addEdge(relPath, sibling, 'inferred')
			}
		}

		for (const comp of testFact.mountedComponents || []) {
			const compFile = findMatchingComponentFile(files, comp)
			graph.addEdge(relPath, compFile || `component#${comp}`, compFile ? 'resolved' : 'inferred')
		}

		for (const routeUrl of testFact.visitedRoutes || []) {
			const routeFile = findMatchingRouteFile(files, routeUrl)
			if (routeFile) {
				graph.addEdge(relPath, routeFile, 'inferred')
			}
		}

		if (testFact.stepDefinitions) {
			for (const def of testFact.stepDefinitions) {
				const stepNodeId = `${relPath}#step:${def.lineStart}`
				graph.addNode({
					id: stepNodeId,
					filePath: relPath,
					symbolName: def.pattern,
					kind: 'bdd-step-def',
					confidence: 'resolved',
					uses: new Set(),
					usedBy: new Set(),
					metadata: {
						keyword: def.keyword,
						pattern: def.pattern,
						lineStart: def.lineStart,
						lineEnd: def.lineEnd
					}
				})
				graph.addEdge(relPath, stepNodeId, 'resolved')

				for (const comp of def.referencedComponents || []) {
					const compFile = findMatchingComponentFile(files, comp)
					const targetId = compFile || `component#${comp}`
					graph.addEdge(stepNodeId, targetId, compFile ? 'resolved' : 'inferred')
					graph.addEdge(relPath, targetId, compFile ? 'resolved' : 'inferred')
				}
				for (const routeUrl of def.referencedRoutes || []) {
					const routeFile = findMatchingRouteFile(files, routeUrl)
					if (routeFile) {
						graph.addEdge(stepNodeId, routeFile, 'inferred')
						graph.addEdge(relPath, routeFile, 'inferred')
					}
				}
			}
		}
	}

	if (!hasTargetFeature) return

	// Second pass: match target .feature scenario steps against all registered step definitions
	for (const relPath of targetFiles) {
		const rec = files.get(relPath)
		if (!rec || rec.facts.kind !== 'test' || !rec.facts.test?.feature) continue

		for (const scenario of rec.facts.test.feature.scenarios) {
			const scenarioNodeId = `${relPath}#scenario:${scenario.lineStart}`
			graph.addNode({
				id: scenarioNodeId,
				filePath: relPath,
				symbolName: scenario.title,
				kind: 'bdd-scenario',
				confidence: 'resolved',
				uses: new Set(),
				usedBy: new Set(),
				metadata: {
					kind: scenario.kind,
					title: scenario.title,
					tags: scenario.tags,
					lineStart: scenario.lineStart,
					lineEnd: scenario.lineEnd
				}
			})
			graph.addEdge(relPath, scenarioNodeId, 'resolved')

			for (const step of scenario.steps) {
				// Clear any stale match from a prior delta-sync cycle before re-matching
				step.matchedDefinition = undefined
				const matched = matchBddStep(step, allStepDefs)
				if (!matched) continue

				step.matchedDefinition = matched
				const stepNodeId = `${matched.filePath}#step:${matched.lineStart}`
				graph.addEdge(scenarioNodeId, stepNodeId, 'resolved')
				graph.addEdge(relPath, matched.filePath, 'resolved')

				// Propagate exercised targets from matched step definition to the feature file
				const stepNode = graph.getNode(stepNodeId)
				if (stepNode) {
					for (const target of stepNode.uses) {
						graph.addEdge(relPath, target, 'inferred')
					}
				}
			}
		}
	}
}

/**
 * Wires test ↔ step ↔ source edges in ProjectGraph and resolves BDD scenario steps
 * against all indexed step definitions.
 */
export function linkTestAndBddEdges(files: Map<string, IFileRecord>, graph: IProjectGraph): void {
	linkTestAndBddEdgesForFiles(new Set(files.keys()), files, graph)
}

export function flattenTestBlocks(blocks: ITestBlockFact[] = []): ITestBlockFact[] {
	const out: ITestBlockFact[] = []
	const visit = (list: ITestBlockFact[]) => {
		for (const b of list) {
			out.push(b)
			if (b.children) visit(b.children)
		}
	}
	visit(blocks)
	return out
}

export function countTestCases(blocks: ITestBlockFact[] = []): number {
	let count = 0
	for (const b of flattenTestBlocks(blocks)) {
		if (b.kind === 'it' || b.kind === 'test') count++
	}
	return count
}

/**
 * Builds the aggregated workspace test & BDD coverage summary exposed on IWorkspaceIndex.
 */
export function buildWorkspaceTestSummary(
	files: Map<string, IFileRecord>,
	graph: IProjectGraph,
	root?: string,
	packageCache?: Map<string, string>
): IWorkspaceTestSummary {
	const detectedRunners = detectWorkspaceTestRunners(root, packageCache)
	const coverageBySource = new Map<string, Set<string>>()
	const sourcesByTest = new Map<string, Set<string>>()
	const unmatchedBddSteps: IUnmatchedBddStep[] = []

	let totalTestFiles = 0
	let unitFiles = 0
	let e2eFiles = 0
	let bddFeatureFiles = 0
	let bddStepFiles = 0
	let totalTestCases = 0
	let totalBddScenarios = 0
	let totalStepDefinitions = 0

	const recordCoverage = (testFile: string, targetFile: string) => {
		if (!sourcesByTest.has(testFile)) sourcesByTest.set(testFile, new Set())
		sourcesByTest.get(testFile)!.add(targetFile)
		if (!coverageBySource.has(targetFile)) coverageBySource.set(targetFile, new Set())
		coverageBySource.get(targetFile)!.add(testFile)
	}

	for (const [relPath, rec] of files.entries()) {
		if (rec.facts.kind !== 'test') continue
		totalTestFiles++

		const tf = rec.facts.test
		if (tf) {
			if (tf.testKind === 'unit') unitFiles++
			else if (tf.testKind === 'e2e') e2eFiles++
			else if (tf.testKind === 'bdd') bddFeatureFiles++
			else if (tf.testKind === 'bdd-steps') bddStepFiles++

			totalTestCases += countTestCases(tf.blocks)
			if (tf.stepDefinitions) totalStepDefinitions += tf.stepDefinitions.length
			if (tf.feature) {
				totalBddScenarios += tf.feature.scenarios.length
				for (const scenario of tf.feature.scenarios) {
					for (const step of scenario.steps) {
						if (!step.matchedDefinition) {
							unmatchedBddSteps.push({
								featureFile: relPath,
								scenarioTitle: scenario.title,
								scenarioLine: scenario.lineStart,
								keyword: step.keyword,
								resolvedKeyword: step.resolvedKeyword,
								text: step.text,
								line: step.line
							})
						}
					}
				}
			}
		} else {
			unitFiles++
		}

		const testNode = graph.getNode(relPath)
		if (testNode) {
			for (const usedId of testNode.uses) {
				const [targetFile] = usedId.split('#')
				const targetRec = files.get(targetFile)
				if (targetRec && !NON_SOURCE_TEST_KINDS.has(targetRec.facts.kind)) {
					recordCoverage(relPath, targetFile)
				} else if (usedId.startsWith('component#')) {
					recordCoverage(relPath, usedId)
				}
			}
		}
	}

	const untestedSourceFiles: string[] = []
	for (const [relPath, rec] of files.entries()) {
		if (NON_SOURCE_TEST_KINDS.has(rec.facts.kind)) continue
		if (relPath.endsWith('.css') || relPath.endsWith('.scss')) continue

		const hasTestableSurface =
			rec.facts.kind === 'vue-page' ||
			rec.facts.kind === 'vue-component' ||
			rec.facts.kind === 'composable' ||
			rec.facts.kind === 'provider' ||
			rec.facts.kind === 'server-route' ||
			rec.exports.length > 0 ||
			(rec.facts.types && rec.facts.types.length > 0)

		if (hasTestableSurface && !coverageBySource.has(relPath)) {
			untestedSourceFiles.push(relPath)
		}
	}
	untestedSourceFiles.sort()

	const sortedCoverage = new Map<string, string[]>()
	for (const [k, v] of coverageBySource.entries()) {
		sortedCoverage.set(k, Array.from(v).sort())
	}
	const sortedSourcesByTest = new Map<string, string[]>()
	for (const [k, v] of sourcesByTest.entries()) {
		sortedSourcesByTest.set(k, Array.from(v).sort())
	}

	return {
		detectedRunners,
		totalTestFiles,
		unitFiles,
		e2eFiles,
		bddFeatureFiles,
		bddStepFiles,
		totalTestCases,
		totalBddScenarios,
		totalStepDefinitions,
		unmatchedBddSteps,
		untestedSourceFiles,
		coverageBySource: sortedCoverage,
		sourcesByTest: sortedSourcesByTest
	}
}
