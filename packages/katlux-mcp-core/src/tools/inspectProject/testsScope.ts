/**
 * Handler and formatter for `katlux_inspect_project` (`scope: 'tests'`).
 * Surfaces unit/e2e test blocks, BDD .feature scenarios, step definitions,
 * unmatched steps, untested source files, and passive failure correlation.
 */

import { countTestCases, flattenTestBlocks } from '../../introspection/analyzers/testAnalyzer.js'
import { correlateFailingTests } from '../../introspection/analyzers/testReportParser.js'
import { computeWorkingTreeDiff } from '../../introspection/git/semanticDiff.js'
import { extractSourceSnippet, formatUntrustedSourceSnippet } from './formatting.js'
import type {
	IBddScenarioFact,
	IBddStepDefinitionFact,
	IFileRecord,
	ITestBlockFact,
	IWorkspaceIndex
} from '../../introspection/types.js'

function formatCoversLine(index: IWorkspaceIndex, testPath: string): string | null {
	const covered = index.testSummary?.sourcesByTest.get(testPath) || []
	if (covered.length === 0) return null

	const formatted = covered.slice(0, 4).map(src => {
		if (src.startsWith('component#')) return `<${src.slice('component#'.length)}>`
		const rec = index.files.get(src)
		if (rec?.facts.types && rec.facts.types.length > 0 && rec.facts.types[0].lineStart) {
			return `${src} [L${rec.facts.types[0].lineStart}-L${rec.facts.types[0].lineEnd ?? rec.facts.types[0].lineStart}]`
		}
		return src
	})
	const extra = covered.length > 4 ? ` (+${covered.length - 4} more)` : ''
	return `    covers: ${formatted.join(', ')}${extra}`
}

function renderBlockTree(
	blocks: ITestBlockFact[],
	targetLower: string | undefined,
	indent: string,
	out: string[],
	maxItems = 20
): void {
	for (const b of blocks) {
		if (out.length >= maxItems) return
		const modStr = b.modifier ? `.${b.modifier}` : ''
		const selfMatches = !targetLower || b.title.toLowerCase().includes(targetLower)
		const childMatches = b.children
			? flattenTestBlocks(b.children).some(c => c.title.toLowerCase().includes(targetLower || ''))
			: false

		if (!targetLower || selfMatches || childMatches) {
			out.push(`${indent}L${b.lineStart}-L${b.lineEnd} ${b.kind}${modStr}("${b.title}")`)
			if (b.children && b.children.length > 0) {
				renderBlockTree(
					b.children,
					selfMatches ? undefined : targetLower,
					`${indent}  `,
					out,
					maxItems
				)
			}
		}
	}
}

function renderScenarioLines(scenario: IBddScenarioFact, out: string[]): void {
	const kindLabel =
		scenario.kind === 'background'
			? 'Background'
			: scenario.kind === 'scenario-outline'
				? 'Scenario Outline'
				: 'Scenario'
	const tagStr = scenario.tags.length > 0 ? ` (${scenario.tags.join(' ')})` : ''
	out.push(`    L${scenario.lineStart}-L${scenario.lineEnd} ${kindLabel}: ${scenario.title}${tagStr}`)
	for (const step of scenario.steps) {
		if (step.matchedDefinition) {
			const m = step.matchedDefinition
			out.push(`      -> ${step.keyword} "${step.text}" -> ${m.filePath} [L${m.lineStart}-L${m.lineEnd}]`)
		} else {
			out.push(`      -> ${step.keyword} "${step.text}" -> [UNMATCHED STEP: no step definition found]`)
		}
	}
}

function handleBddMode(
	index: IWorkspaceIndex,
	limit: number,
	offset: number,
	format: 'text' | 'json',
	includeCode: boolean
): string {
	const featureEntries: Array<{ filePath: string; record: IFileRecord }> = []
	for (const [relPath, rec] of index.files.entries()) {
		if (rec.facts.kind === 'test' && rec.facts.test?.testKind === 'bdd' && rec.facts.test.feature) {
			featureEntries.push({ filePath: relPath, record: rec })
		}
	}
	featureEntries.sort((a, b) => a.filePath.localeCompare(b.filePath))

	const start = Math.min(offset, featureEntries.length)
	const end = Math.min(offset + limit, featureEntries.length)
	const sliced = featureEntries.slice(start, end)
	const unmatched = index.testSummary?.unmatchedBddSteps || []

	if (format === 'json') {
		return JSON.stringify(
			{
				mode: 'bdd',
				totalFeatures: featureEntries.length,
				totalScenarios: index.testSummary?.totalBddScenarios ?? 0,
				unmatchedStepsCount: unmatched.length,
				offset,
				limit,
				features: sliced.map(e => ({
					filePath: e.filePath,
					runner: e.record.facts.test?.runner,
					feature: e.record.facts.test?.feature
				}))
			},
			null,
			2
		)
	}

	const lines: string[] = [
		`[tests:bdd] ${featureEntries.length} feature file(s), ${index.testSummary?.totalBddScenarios ?? 0} scenario(s), ${unmatched.length} unmatched step(s)`
	]
	if (sliced.length === 0) {
		lines.push('  No Gherkin .feature files found in workspace.')
		return lines.join('\n')
	}

	for (const { filePath, record } of sliced) {
		const tf = record.facts.test!
		const feat = tf.feature!
		const tags = feat.tags.length > 0 ? ` (${feat.tags.join(' ')})` : ''
		lines.push(`\n  ${filePath} (${tf.testKind}, ${tf.runner})`)
		lines.push(`    L${feat.lineStart}-L${feat.lineEnd} Feature: ${feat.title}${tags}`)
		for (const scenario of feat.scenarios) {
			renderScenarioLines(scenario, lines)
		}
		if (includeCode) {
			const code = extractSourceSnippet(index.root, filePath, feat.lineStart, Math.min(feat.lineEnd, feat.lineStart + 30))
			if (code) lines.push(formatUntrustedSourceSnippet(filePath, feat.lineStart, Math.min(feat.lineEnd, feat.lineStart + 30), 'ts', code))
		}
	}

	return lines.join('\n')
}

function handleStepsMode(
	index: IWorkspaceIndex,
	keywordFilter: string,
	limit: number,
	offset: number,
	format: 'text' | 'json',
	includeCode: boolean
): string {
	const kwLower = keywordFilter.toLowerCase()
	const matchedDefs: Array<{ filePath: string; def: IBddStepDefinitionFact }> = []

	for (const relPath of Array.from(index.files.keys()).sort()) {
		const rec = index.files.get(relPath)!
		if (rec.facts.kind !== 'test' || !rec.facts.test?.stepDefinitions) continue
		for (const def of rec.facts.test.stepDefinitions) {
			const hay = `${def.keyword} ${def.pattern} ${relPath} ${(def.referencedComponents || []).join(' ')} ${(def.referencedRoutes || []).join(' ')}`.toLowerCase()
			if (!kwLower || hay.includes(kwLower)) {
				matchedDefs.push({ filePath: relPath, def })
			}
		}
	}

	const unmatched = (index.testSummary?.unmatchedBddSteps || []).filter(u =>
		!kwLower || `${u.keyword} ${u.text} ${u.featureFile} ${u.scenarioTitle}`.toLowerCase().includes(kwLower)
	)

	const start = Math.min(offset, matchedDefs.length)
	const end = Math.min(offset + limit, matchedDefs.length)
	const sliced = matchedDefs.slice(start, end)

	if (format === 'json') {
		return JSON.stringify(
			{
				mode: 'steps',
				filter: keywordFilter || undefined,
				totalDefinitions: matchedDefs.length,
				unmatchedSteps: unmatched,
				offset,
				limit,
				stepDefinitions: sliced
			},
			null,
			2
		)
	}

	const filterLabel = keywordFilter ? ` matching "${keywordFilter}"` : ''
	const lines: string[] = [
		`[tests:steps] ${matchedDefs.length} step definition(s)${filterLabel}, ${unmatched.length} unmatched .feature step(s)`
	]

	for (const { filePath, def } of sliced) {
		const patDisplay = def.isRegex ? `/${def.pattern}/${def.regexFlags || ''}` : `"${def.pattern}"`
		const paramsStr = def.parameters.length > 0 ? ` (${def.parameters.join(', ')})` : ''
		const refs = [
			...(def.referencedComponents || []).map(c => `<${c}>`),
			...(def.referencedRoutes || [])
		]
		const refStr = refs.length > 0 ? ` -> exercises: ${refs.join(', ')}` : ''
		lines.push(`  ${filePath} [L${def.lineStart}-L${def.lineEnd}] ${def.keyword} ${patDisplay}${paramsStr}${refStr}`)
		if (includeCode) {
			const code = extractSourceSnippet(index.root, filePath, def.lineStart, def.lineEnd)
			if (code) lines.push(formatUntrustedSourceSnippet(filePath, def.lineStart, def.lineEnd, 'ts', code))
		}
	}

	if (unmatched.length > 0) {
		lines.push('\n  Unmatched .feature steps:')
		for (const u of unmatched.slice(0, 15)) {
			lines.push(`    ${u.featureFile}:${u.line} (${u.scenarioTitle}) -> ${u.keyword} "${u.text}" [UNMATCHED STEP]`)
		}
		if (unmatched.length > 15) {
			lines.push(`    … and ${unmatched.length - 15} more unmatched step(s)`)
		}
	}

	return lines.join('\n')
}

function handleUnmatchedStepsMode(
	index: IWorkspaceIndex,
	limit: number,
	offset: number,
	format: 'text' | 'json'
): string {
	const unmatched = index.testSummary?.unmatchedBddSteps || []
	const start = Math.min(offset, unmatched.length)
	const end = Math.min(offset + limit, unmatched.length)
	const sliced = unmatched.slice(start, end)

	if (format === 'json') {
		return JSON.stringify(
			{
				mode: 'unmatched-steps',
				total: unmatched.length,
				offset,
				limit,
				unmatchedSteps: sliced
			},
			null,
			2
		)
	}

	if (unmatched.length === 0) {
		return '[tests:unmatched-steps] 0 unmatched BDD steps — all .feature steps resolve to step definitions.'
	}

	const lines = [
		`[tests:unmatched-steps] ${unmatched.length} unmatched .feature step(s):`
	]
	for (const u of sliced) {
		lines.push(
			`  ${u.featureFile}:${u.line} (L${u.scenarioLine} Scenario: ${u.scenarioTitle}) -> ${u.keyword} "${u.text}" [UNMATCHED STEP: no step definition found]`
		)
	}
	return lines.join('\n')
}

function handleUntestedMode(
	index: IWorkspaceIndex,
	limit: number,
	offset: number,
	format: 'text' | 'json'
): string {
	const untested = index.testSummary?.untestedSourceFiles || []
	const diff = computeWorkingTreeDiff(index, 'working')
	const modifiedMap = new Map(diff.available ? diff.files.map(f => [f.path, f]) : [])

	// Prioritize modified untested files at the top so AI spots risky untested edits immediately
	const ordered = [...untested].sort((a, b) => {
		const aMod = modifiedMap.has(a) ? 0 : 1
		const bMod = modifiedMap.has(b) ? 0 : 1
		return aMod - bMod || a.localeCompare(b)
	})

	const start = Math.min(offset, ordered.length)
	const end = Math.min(offset + limit, ordered.length)
	const sliced = ordered.slice(start, end)

	if (format === 'json') {
		return JSON.stringify(
			{
				mode: 'untested',
				total: ordered.length,
				offset,
				limit,
				untestedFiles: sliced.map(filePath => {
					const rec = index.files.get(filePath)
					const mod = modifiedMap.get(filePath)
					return {
						filePath,
						kind: rec?.facts.kind,
						exports: rec?.exports || [],
						modifiedInWorkingTree: Boolean(mod),
						modifiedSymbols: mod?.symbols.map(s => s.name)
					}
				})
			},
			null,
			2
		)
	}

	if (ordered.length === 0) {
		return '[tests:untested] All indexed source files have at least 1 linked test.'
	}

	const lines = [
		`[tests:untested] ${ordered.length} source file(s) with 0 linked tests:`
	]
	for (const filePath of sliced) {
		const rec = index.files.get(filePath)
		const mod = modifiedMap.get(filePath)
		const modBadge = mod
			? ` [MODIFIED IN WORKING TREE: ${mod.symbols.map(s => s.name).join(', ') || mod.status}]`
			: ''
		const expSummary = rec && rec.exports.length > 0 ? ` exports: ${rec.exports.slice(0, 4).join(', ')}` : ''
		lines.push(`  - ${filePath} (${rec?.facts.kind || 'source'})${modBadge}${expSummary}`)
	}
	return lines.join('\n')
}

function handleFailingMode(
	index: IWorkspaceIndex,
	explicitReportPath: string | undefined,
	includeCode: boolean,
	limit: number,
	offset: number,
	format: 'text' | 'json'
): string {
	const { discovery, correlated } = correlateFailingTests(index, explicitReportPath)

	const start = Math.min(offset, correlated.length)
	const end = Math.min(offset + limit, correlated.length)
	const sliced = correlated.slice(start, end)

	if (format === 'json') {
		return JSON.stringify(
			{
				mode: 'failing',
				reportsFound: discovery.reportsFound,
				checkedPaths: discovery.checkedPaths,
				totalFailures: correlated.length,
				offset,
				limit,
				failures: sliced
			},
			null,
			2
		)
	}

	if (discovery.reportsFound.length === 0) {
		return (
			`[tests:failing] No passive test report files found.\n` +
			`  Checked: ${discovery.checkedPaths.join(', ')}\n` +
			`  Hint: Generate a JSON/XML report (e.g. .vitest-results.json, test-results/results.json, junit.xml) or pass target="failing:<relative-report-path>".`
		)
	}

	if (correlated.length === 0) {
		return `[tests:failing] Scanned ${discovery.reportsFound.map(r => r.path).join(', ')} — 0 failing tests.`
	}

	const lines = [
		`[tests:failing] ${correlated.length} failing test(s) from ${discovery.reportsFound.map(r => `${r.path} (${r.format})`).join(', ')}:`
	]

	for (const item of sliced) {
		const f = item.failure
		const staleTag = item.isStaleReport ? ' [STALE REPORT: source edited after report]' : ''
		const locStr = f.line ? `:${f.line}` : ''
		lines.push(`\n  ${f.file}${locStr} — ${f.title}${staleTag}`)
		lines.push(`    error: ${f.error}`)

		if (item.matchedBlock) {
			lines.push(
				`    block: ${item.matchedTestFile || f.file} [L${item.matchedBlock.lineStart}-L${item.matchedBlock.lineEnd}] ${item.matchedBlock.kind}("${item.matchedBlock.title}")`
			)
		}
		if (item.exercisedSources.length > 0) {
			lines.push(`    exercises: ${item.exercisedSources.join(', ')}`)
		}
		if (item.modifiedSources.length > 0) {
			lines.push('    likely root cause (modified in working tree):')
			for (const mod of item.modifiedSources) {
				if (mod.symbols.length === 0) {
					lines.push(`      ~ ${mod.filePath} (${mod.status})`)
				} else {
					for (const sym of mod.symbols) {
						const range = sym.lineStart ? ` [L${sym.lineStart}-L${sym.lineEnd ?? sym.lineStart}]` : ''
						const impTag = sym.matchesImportedSymbol ? ' [imported by failing test]' : ''
						lines.push(`      ~ ${mod.filePath} -> ${sym.kind} ${sym.name}${range} (${sym.change})${impTag}`)
					}
				}
			}
		}

		if (includeCode && item.matchedTestFile && item.matchedBlock) {
			const code = extractSourceSnippet(
				index.root,
				item.matchedTestFile,
				item.matchedBlock.lineStart,
				Math.min(item.matchedBlock.lineEnd, item.matchedBlock.lineStart + 25)
			)
			if (code) {
				lines.push(
					formatUntrustedSourceSnippet(
						item.matchedTestFile,
						item.matchedBlock.lineStart,
						Math.min(item.matchedBlock.lineEnd, item.matchedBlock.lineStart + 25),
						'ts',
						code
					)
				)
			}
		}
	}

	return lines.join('\n')
}

function testFileMatchesTarget(index: IWorkspaceIndex, testPath: string, rec: IFileRecord, targetLower: string): boolean {
	if (testPath.toLowerCase().includes(targetLower)) return true

	const coveredSources = index.testSummary?.sourcesByTest.get(testPath) || []
	for (const src of coveredSources) {
		if (src.toLowerCase().includes(targetLower)) return true
		const srcRec = index.files.get(src)
		if (srcRec?.exports.some(e => e.toLowerCase().includes(targetLower))) return true
		if (srcRec?.facts.types?.some(t => t.name.toLowerCase().includes(targetLower))) return true
	}

	for (const imp of rec.imports) {
		if (imp.source.toLowerCase().includes(targetLower)) return true
		if (imp.specifiers.some(s => s.imported.toLowerCase().includes(targetLower) || s.local.toLowerCase().includes(targetLower))) {
			return true
		}
	}

	const tf = rec.facts.test
	if (!tf) return false

	if (tf.mountedComponents?.some(c => c.toLowerCase().includes(targetLower))) return true
	if (tf.visitedRoutes?.some(r => r.toLowerCase().includes(targetLower))) return true

	if (tf.blocks) {
		const flat = flattenTestBlocks(tf.blocks)
		if (flat.some(b => b.title.toLowerCase().includes(targetLower))) return true
	}

	if (tf.feature) {
		if (tf.feature.title.toLowerCase().includes(targetLower)) return true
		if (tf.feature.tags.some(t => t.toLowerCase().includes(targetLower))) return true
		for (const s of tf.feature.scenarios) {
			if (s.title.toLowerCase().includes(targetLower)) return true
			if (s.tags.some(t => t.toLowerCase().includes(targetLower))) return true
			if (s.steps.some(st => st.text.toLowerCase().includes(targetLower))) return true
		}
	}

	if (tf.stepDefinitions) {
		for (const d of tf.stepDefinitions) {
			if (d.pattern.toLowerCase().includes(targetLower)) return true
			if (d.referencedComponents?.some(c => c.toLowerCase().includes(targetLower))) return true
			if (d.referencedRoutes?.some(r => r.toLowerCase().includes(targetLower))) return true
		}
	}

	return false
}

export function handleTests(
	index: IWorkspaceIndex,
	target: string | undefined,
	includeCode: boolean,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const trimmed = target?.trim() || ''
	const lower = trimmed.toLowerCase()

	if (lower === 'bdd') {
		return handleBddMode(index, limit, offset, format, includeCode)
	}
	if (lower === 'steps' || lower.startsWith('steps:')) {
		const keyword = lower.startsWith('steps:') ? trimmed.slice(6).trim() : ''
		return handleStepsMode(index, keyword, limit, offset, format, includeCode)
	}
	if (lower === 'unmatched-steps') {
		return handleUnmatchedStepsMode(index, limit, offset, format)
	}
	if (lower === 'untested') {
		return handleUntestedMode(index, limit, offset, format)
	}
	if (lower === 'failing' || lower.startsWith('failing:')) {
		const explicitReport = lower.startsWith('failing:') ? trimmed.slice(8).trim() : undefined
		return handleFailingMode(index, explicitReport, includeCode, limit, offset, format)
	}

	const matchedFiles: Array<{ filePath: string; record: IFileRecord }> = []
	for (const relPath of Array.from(index.files.keys()).sort()) {
		const rec = index.files.get(relPath)!
		if (rec.facts.kind !== 'test') continue
		if (!lower || testFileMatchesTarget(index, relPath, rec, lower)) {
			matchedFiles.push({ filePath: relPath, record: rec })
		}
	}

	const start = Math.min(offset, matchedFiles.length)
	const end = Math.min(offset + limit, matchedFiles.length)
	const sliced = matchedFiles.slice(start, end)

	let totalCases = 0
	let totalScenarios = 0
	for (const { record } of matchedFiles) {
		const tf = record.facts.test
		if (tf?.blocks) totalCases += countTestCases(tf.blocks)
		if (tf?.feature) totalScenarios += tf.feature.scenarios.length
	}

	if (format === 'json') {
		return JSON.stringify(
			{
				target: trimmed || undefined,
				detectedRunners: index.testSummary?.detectedRunners || [],
				totalFiles: matchedFiles.length,
				totalTestCases: totalCases,
				totalBddScenarios: totalScenarios,
				unmatchedBddStepsCount: index.testSummary?.unmatchedBddSteps.length ?? 0,
				untestedSourceFilesCount: index.testSummary?.untestedSourceFiles.length ?? 0,
				offset,
				limit,
				tests: sliced.map(({ filePath, record }) => ({
					filePath,
					...record.facts.test,
					covers: index.testSummary?.sourcesByTest.get(filePath) || []
				}))
			},
			null,
			2
		)
	}

	if (matchedFiles.length === 0) {
		if (!trimmed) {
			return '[tests] No test files indexed in workspace.'
		}
		return `[tests] Target: "${trimmed}" — 0 matching test files.`
	}

	const summary = index.testSummary
	const lines: string[] = []
	if (trimmed) {
		lines.push(
			`[tests] Target: "${trimmed}" — ${matchedFiles.length} test file(s) (${totalCases} test cases, ${totalScenarios} BDD scenarios)`
		)
	} else {
		const runners = summary?.detectedRunners.length ? summary.detectedRunners.join(', ') : 'none detected'
		lines.push(
			`[tests] Workspace Suite — ${matchedFiles.length} test file(s) (${totalCases} test cases, ${totalScenarios} BDD scenarios) | runners: ${runners}`
		)
		if (summary && summary.unmatchedBddSteps.length > 0) {
			lines.push(`  Unmatched BDD steps: ${summary.unmatchedBddSteps.length} (use target="unmatched-steps")`)
		}
		if (summary && summary.untestedSourceFiles.length > 0) {
			lines.push(`  Untested source files: ${summary.untestedSourceFiles.length} (use target="untested")`)
		}
	}

	for (const { filePath, record } of sliced) {
		const tf = record.facts.test
		const kindRunner = tf ? `(${tf.testKind}, ${tf.runner})` : '(test)'
		lines.push(`\n  ${filePath} ${kindRunner}`)

		const coversLine = formatCoversLine(index, filePath)
		if (coversLine) lines.push(coversLine)

		if (tf?.blocks && tf.blocks.length > 0) {
			const blockLines: string[] = []
			const blockFilter = lower && !filePath.toLowerCase().includes(lower) && !(index.testSummary?.sourcesByTest.get(filePath) || []).some(s => s.toLowerCase().includes(lower))
				? lower
				: undefined
			renderBlockTree(tf.blocks, blockFilter, '    ', blockLines, 16)
			if (blockLines.length === 0) {
				renderBlockTree(tf.blocks, undefined, '    ', blockLines, 16)
			}
			lines.push(...blockLines)
		}

		if (tf?.feature) {
			for (const scenario of tf.feature.scenarios) {
				renderScenarioLines(scenario, lines)
			}
		}

		if (tf?.stepDefinitions && tf.stepDefinitions.length > 0) {
			for (const def of tf.stepDefinitions.slice(0, 12)) {
				const pat = def.isRegex ? `/${def.pattern}/${def.regexFlags || ''}` : `"${def.pattern}"`
				lines.push(`    L${def.lineStart}-L${def.lineEnd} ${def.keyword}(${pat})`)
			}
			if (tf.stepDefinitions.length > 12) {
				lines.push(`    … and ${tf.stepDefinitions.length - 12} more step definitions`)
			}
		}

		if (includeCode) {
			const code = extractSourceSnippet(index.root, filePath, 1, 30)
			if (code) lines.push(formatUntrustedSourceSnippet(filePath, 1, 30, 'ts', code))
		}
	}

	return lines.join('\n')
}

