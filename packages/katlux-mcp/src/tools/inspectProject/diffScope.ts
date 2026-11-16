/**
 * Handler and formatter for `katlux_inspect_project` (`scope: 'diff'`).
 */

import {
	isDangerousTargetInput,
	resolveCommitSha,
	validateGitRef,
	validateGitRefOrRange
} from '../../introspection/git/runGit.js'
import {
	MAX_LOG_COMMITS,
	computeRefOrRangeDiff,
	computeWorkingTreeDiff,
	filterDiffBySymbolOrFile
} from '../../introspection/git/semanticDiff.js'
import { redactSourceSecrets } from '../../introspection/redact.js'
import type { IDiffSymbolChange, ISemanticDiffResult } from '../../introspection/git/types.js'
import type { IWorkspaceIndex } from '../../introspection/types.js'
import {
	MAX_TEXT_CHARS,
	extractSourceSnippet,
	formatUntrustedSourceSnippet
} from './formatting.js'
import { renderSliceSections, type ISliceItem, type ISliceSection } from './sliceRenderer.js'

export interface IDiffHandlerResult {
	text: string
	isError?: boolean
}

type TTargetClassification =
	| { kind: 'working' }
	| { kind: 'staged' }
	| { kind: 'ref'; ref: string }
	| { kind: 'filter'; filter: string }
	| { kind: 'invalid'; message: string }

function hasIndexMatch(index: IWorkspaceIndex, targetLower: string): boolean {
	for (const [relPath, rec] of index.files.entries()) {
		if (relPath.toLowerCase().includes(targetLower)) return true
		if (rec.exports.some(e => e.toLowerCase().includes(targetLower))) return true
		if (rec.facts.types?.some(t => t.name.toLowerCase().includes(targetLower))) return true
		if (rec.facts.providers?.some(p => p.name.toLowerCase().includes(targetLower))) return true
		if (rec.facts.componentUsages?.some(u => u.name.toLowerCase().includes(targetLower))) return true
		if (rec.facts.routes?.some(r => r.path.toLowerCase().includes(targetLower))) return true
	}
	return false
}

function classifyDiffTarget(index: IWorkspaceIndex, target?: string): TTargetClassification {
	if (!target || !target.trim()) {
		return { kind: 'working' }
	}
	const trimmed = target.trim()
	const lower = trimmed.toLowerCase()

	if (lower === 'working') return { kind: 'working' }
	if (lower === 'staged') return { kind: 'staged' }

	if (isDangerousTargetInput(trimmed)) {
		return {
			kind: 'invalid',
			message: `Invalid or unsafe git target "${trimmed}": option flags, path traversal, and shell metacharacters are rejected.`
		}
	}

	if (lower.startsWith('log:')) {
		const m = trimmed.match(/^log:(-?\d+)$/i)
		if (!m) {
			return {
				kind: 'invalid',
				message: `Invalid log target "${trimmed}". Expected "log:<n>" with 1 <= n <= ${MAX_LOG_COMMITS}.`
			}
		}
		const n = Number.parseInt(m[1], 10)
		if (n < 1) {
			return {
				kind: 'invalid',
				message: `Invalid log target "${trimmed}": commit count must be >= 1.`
			}
		}
		return { kind: 'ref', ref: trimmed }
	}

	if (trimmed.includes('..')) {
		const rangeCheck = validateGitRefOrRange(trimmed)
		if (!rangeCheck.valid) {
			return {
				kind: 'invalid',
				message: `Invalid git range "${trimmed}".`
			}
		}
		return { kind: 'ref', ref: trimmed }
	}

	if (
		trimmed === 'HEAD' ||
		trimmed.startsWith('HEAD~') ||
		trimmed.startsWith('HEAD^') ||
		trimmed.includes('~') ||
		trimmed.includes('^')
	) {
		if (!validateGitRef(trimmed)) {
			return {
				kind: 'invalid',
				message: `Invalid git ref "${trimmed}".`
			}
		}
		return { kind: 'ref', ref: trimmed }
	}

	// Hex commit SHA (7..40 chars)
	if (/^[0-9a-f]{7,40}$/i.test(trimmed) && !hasIndexMatch(index, lower)) {
		return { kind: 'ref', ref: trimmed }
	}

	// Symbol/file filter if present in index
	if (hasIndexMatch(index, lower)) {
		return { kind: 'filter', filter: trimmed }
	}

	// Otherwise check if it resolves as a branch/tag ref in git
	if (validateGitRef(trimmed) && resolveCommitSha(index.root, trimmed).ok) {
		return { kind: 'ref', ref: trimmed }
	}

	return { kind: 'filter', filter: trimmed }
}

function formatSymbolLine(sym: IDiffSymbolChange): string {
	const prefix =
		sym.change === 'added' || sym.change === 'added-export'
			? '+'
			: sym.change === 'removed' || sym.change === 'removed-export'
				? '-'
				: '~'

	const kindLabel = sym.kind === 'function' ? 'fn' : sym.kind
	const lineRange =
		sym.lineStart !== undefined
			? sym.lineEnd !== undefined && sym.lineEnd >= sym.lineStart
				? ` [L${sym.lineStart}-L${sym.lineEnd}]`
				: ` [L${sym.lineStart}]`
			: ''

	const detailStr = sym.detail ? ` (${sym.detail})` : ''
	const warnStr =
		sym.stillImportedBy && sym.stillImportedBy.length > 0
			? ` ! still imported by: ${sym.stillImportedBy.join(', ')}`
			: ''

	const nameDisplay = sym.kind === 'component' ? sym.name : `${kindLabel} ${sym.name}`
	return `    ${prefix} ${nameDisplay}${lineRange}${detailStr}${warnStr}`
}

function buildCodeSnippetForSymbol(
	index: IWorkspaceIndex,
	filePath: string,
	sym: IDiffSymbolChange,
	isWorkingTree: boolean
): string | undefined {
	const lang: 'vue' | 'ts' = sym.codeLang || (filePath.endsWith('.vue') ? 'vue' : 'ts')

	if (isWorkingTree && sym.change !== 'removed' && sym.change !== 'removed-export' && sym.lineStart !== undefined) {
		const end = sym.lineEnd !== undefined ? sym.lineEnd : sym.lineStart
		try {
			const code = extractSourceSnippet(index.root, filePath, sym.lineStart, end)
			if (code) {
				return formatUntrustedSourceSnippet(filePath, sym.lineStart, end, lang, code)
			}
		} catch {
			// Denylisted or unreadable; fall through
		}
	}

	if (sym.hunkSnippet) {
		const redacted = redactSourceSecrets(sym.hunkSnippet)
		return formatUntrustedSourceSnippet(filePath, sym.lineStart ?? 1, sym.lineEnd, lang, redacted)
	}

	return undefined
}

function applyLimitToResult(result: ISemanticDiffResult, limit: number): ISemanticDiffResult {
	if (!result.available || limit <= 0 || result.files.length <= limit) {
		return result
	}

	const limitedFiles = result.files.slice(0, limit)
	const allowedIds = new Set<string>()
	for (const f of limitedFiles) {
		allowedIds.add(f.path)
		for (const s of f.symbols) allowedIds.add(s.id)
	}

	return {
		...result,
		files: limitedFiles,
		impact: result.impact.filter(imp => allowedIds.has(imp.id)),
		truncated: true
	}
}

/**
 * Executes `scope: 'diff'` and formats compact text or JSON output.
 */
export function handleDiff(
	index: IWorkspaceIndex,
	target: string | undefined,
	includeCode: boolean,
	limit: number,
	format: 'text' | 'json'
): IDiffHandlerResult {
	const classification = classifyDiffTarget(index, target)

	if (classification.kind === 'invalid') {
		return {
			isError: true,
			text: `Error: ${classification.message}`
		}
	}

	let rawResult: ISemanticDiffResult
	let isHistorical = false
	let isWorkingTree = false

	switch (classification.kind) {
		case 'working':
			rawResult = computeWorkingTreeDiff(index, 'working')
			isWorkingTree = true
			break
		case 'staged':
			rawResult = computeWorkingTreeDiff(index, 'staged')
			break
		case 'filter':
			rawResult = filterDiffBySymbolOrFile(computeWorkingTreeDiff(index, 'working'), index, classification.filter)
			isWorkingTree = true
			break
		case 'ref':
			rawResult = computeRefOrRangeDiff(index, classification.ref)
			isHistorical = true
			break
	}

	const bounded = applyLimitToResult(rawResult, limit)

	if (format === 'json') {
		const hasSkipped =
			bounded.skipped.denylisted > 0 ||
			bounded.skipped.binary > 0 ||
			bounded.skipped.oversized > 0

		return {
			text: JSON.stringify(
				{
					ref: bounded.ref,
					available: bounded.available,
					...(bounded.reason ? { reason: bounded.reason, message: bounded.unavailableMessage } : {}),
					files: bounded.files.map(f => ({
						path: f.path,
						...(f.oldPath ? { oldPath: f.oldPath } : {}),
						status: f.status,
						added: f.added,
						removed: f.removed,
						symbols: f.symbols.map(s => ({
							id: s.id,
							name: s.name,
							kind: s.kind,
							change: s.change,
							...(s.lineStart !== undefined ? { lineStart: s.lineStart } : {}),
							...(s.lineEnd !== undefined ? { lineEnd: s.lineEnd } : {}),
							...(s.signatureBefore !== undefined ? { signatureBefore: s.signatureBefore } : {}),
							...(s.signatureAfter !== undefined ? { signatureAfter: s.signatureAfter } : {}),
							...(s.detail ? { detail: s.detail } : {}),
							...(s.stillImportedBy ? { stillImportedBy: s.stillImportedBy } : {})
						}))
					})),
					impact: bounded.impact,
					...(bounded.linkedTasks.length > 0 ? { linkedTasks: bounded.linkedTasks } : {}),
					...(bounded.commits ? { commits: bounded.commits } : {}),
					...(hasSkipped ? { skipped: bounded.skipped } : {}),
					truncated: bounded.truncated
				},
				null,
				2
			)
		}
	}

	if (!bounded.available) {
		return {
			text: `[diff] Git unavailable (${bounded.reason || 'unavailable'}): ${bounded.unavailableMessage || 'not a git repository'}`
		}
	}

	const totalSymbols = bounded.files.reduce((acc, f) => acc + f.symbols.length, 0)
	const header = `[diff] Ref: ${bounded.ref} — ${bounded.files.length} file(s) changed, ${totalSymbols} symbol(s) impacted`

	const sections: ISliceSection[] = []

	// 1. Modified Symbols
	if (bounded.files.length > 0) {
		const items: ISliceItem[] = []
		for (const f of bounded.files) {
			const statusMeta =
				f.status === 'renamed' && f.oldPath
					? ` (renamed from ${f.oldPath})`
					: f.status === 'untracked'
						? ' (untracked)'
						: f.status === 'deleted'
							? ' (deleted)'
							: ''
			const fileLead = `  ${f.path}${statusMeta}`

			if (f.symbols.length > 0) {
				for (let i = 0; i < f.symbols.length; i++) {
					const sym = f.symbols[i]
					const leadLines = i === 0 ? [fileLead, formatSymbolLine(sym)] : [formatSymbolLine(sym)]
					const codeSnippet = includeCode ? buildCodeSnippetForSymbol(index, f.path, sym, isWorkingTree) : undefined
					items.push({ leadLines, codeSnippet })
				}
			} else {
				items.push({
					leadLines: [fileLead, `    (${f.status}, +${f.added}/-${f.removed})`]
				})
			}
		}

		sections.push({
			title: 'Modified Symbols:',
			items
		})
	}

	// 2. Impact
	if (bounded.impact.length > 0) {
		const impactItems: ISliceItem[] = bounded.impact.map(imp => {
			const shortName = imp.id.includes('#') ? imp.id.split('#').slice(1).join('#') : imp.id
			const removedSuffix = imp.sinceRemoved ? ' (since removed)' : ''
			const leadLines: string[] = []

			if (imp.usedBy.length > 0) {
				leadLines.push(`  ${shortName}${removedSuffix} <- ${imp.usedBy.join(', ')}`)
				if (imp.uses.length > 0) {
					leadLines.push(`    -> ${imp.uses.join(', ')}`)
				}
			} else if (imp.uses.length > 0) {
				leadLines.push(`  ${shortName}${removedSuffix} -> ${imp.uses.join(', ')}`)
			} else {
				leadLines.push(`  ${shortName}${removedSuffix}`)
			}

			return { leadLines }
		})

		sections.push({
			title: isHistorical ? 'Impact (current HEAD):' : 'Impact (usedBy):',
			items: impactItems
		})
	}

	// 3. Linked Tasks (from commit subjects)
	if (bounded.linkedTasks.length > 0) {
		sections.push({
			title: 'Linked Tasks:',
			items: [{ leadLines: [`  ${bounded.linkedTasks.join(', ')}`] }]
		})
	}

	// 4. Multi-commit log summary
	if (bounded.commits && bounded.commits.length > 1) {
		sections.push({
			title: 'Commits:',
			items: bounded.commits.map(c => ({
				leadLines: [
					`  ${c.shortSha} ${c.subject}${c.linkedTasks.length > 0 ? ` [${c.linkedTasks.join(', ')}]` : ''}`
				]
			}))
		})
	}

	// 5. Skipped file counts (denylisted / binary / oversized — never named)
	const skipParts: string[] = []
	if (bounded.skipped.denylisted > 0) skipParts.push(`${bounded.skipped.denylisted} denylisted file(s)`)
	if (bounded.skipped.binary > 0) skipParts.push(`${bounded.skipped.binary} binary file(s)`)
	if (bounded.skipped.oversized > 0) skipParts.push(`${bounded.skipped.oversized} oversized file(s)`)
	if (skipParts.length > 0) {
		sections.push({
			title: 'Skipped:',
			items: [{ leadLines: [`  ${skipParts.join(', ')}`] }]
		})
	}

	const budget = includeCode ? 5000 : MAX_TEXT_CHARS
	const rendered = renderSliceSections(header, sections, budget, includeCode)
	return { text: rendered }
}

