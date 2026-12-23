/**
 * Output truncation, untrusted-content framing, and source snippet formatting helpers.
 */

import { safeReadFile } from '../../utils/pathConfinement.js'
import { redactSourceSecrets } from '../../introspection/redact.js'
import { getActiveMcpMode } from '../../mode.js'
import type { IInspectBudgetConfig, TTokenBudgetProfile } from '@katlux/mcp-core/types'

export const INSPECT_BUDGET_PROFILES: Record<TTokenBudgetProfile, IInspectBudgetConfig> = {
	compact: {
		profile: 'compact',
		summaryChars: 2800,
		structuralChars: 3400,
		codeChars: 5000,
		maxSnippetLines: 60,
		narrowSnippetLines: 60
	},
	balanced: {
		profile: 'balanced',
		summaryChars: 3600,
		structuralChars: 6000,
		codeChars: 9500,
		maxSnippetLines: 60,
		narrowSnippetLines: 100
	},
	max: {
		profile: 'max',
		summaryChars: 4800,
		structuralChars: 8000,
		codeChars: 11000,
		maxSnippetLines: 80,
		narrowSnippetLines: 130
	}
}

export const MAX_TEXT_CHARS = INSPECT_BUDGET_PROFILES.balanced.structuralChars
export const MAX_CODE_TEXT_CHARS = INSPECT_BUDGET_PROFILES.balanced.codeChars

const SUMMARY_SCOPES = new Set(['overview', 'stats', 'sql'])

export function resolveInspectBudgetProfile(
	rawProfile: string | undefined = process.env.KATLUX_MCP_BUDGET,
	rawMode: string | undefined = getActiveMcpMode() ?? process.env.KATLUX_MCP_MODE
): IInspectBudgetConfig {
	const normalized = rawProfile?.trim().toLowerCase()
	if (normalized === 'compact') return INSPECT_BUDGET_PROFILES.compact
	if (normalized === 'max') return INSPECT_BUDGET_PROFILES.max
	if (normalized === 'balanced') return INSPECT_BUDGET_PROFILES.balanced
	if (rawMode?.trim().toLowerCase() === 'local') return INSPECT_BUDGET_PROFILES.compact
	return INSPECT_BUDGET_PROFILES.balanced
}

export function getScopeCharBudget(
	scope: string,
	includeCode: boolean = false,
	rawProfile?: string,
	rawMode?: string
): number {
	const cfg = resolveInspectBudgetProfile(rawProfile, rawMode)
	if (includeCode) return cfg.codeChars
	return SUMMARY_SCOPES.has(scope) ? cfg.summaryChars : cfg.structuralChars
}

export function truncateAtLineBoundary(text: string, maxChars: number, hint?: string): string {
	if (text.length <= maxChars) {
		return text
	}

	let sliceEnd = text.lastIndexOf('\n', maxChars)
	if (sliceEnd <= 0) {
		sliceEnd = maxChars
	}

	let truncated = text.slice(0, sliceEnd).trimEnd()

	const codeFenceMatches = truncated.match(/```/g)
	if (codeFenceMatches && codeFenceMatches.length % 2 !== 0) {
		truncated += '\n```'
	}

	const openWrapperCount = (truncated.match(/<untrusted-workspace-content\b/g) || []).length
	const closeWrapperCount = (truncated.match(/<\/untrusted-workspace-content>/g) || []).length
	if (openWrapperCount > closeWrapperCount) {
		truncated += '\n      </untrusted-workspace-content>'
	}

	const tokenCapLabel =
		maxChars <= 3400 ? '~800 tokens' : `~${Math.round(maxChars / 400) * 100} tokens`
	const suffix = hint
		? `\n… (truncated at ${tokenCapLabel} cap) — ${hint}`
		: `\n… (truncated at ${tokenCapLabel} cap)`

	return truncated + suffix
}

export function formatUntrustedSourceSnippet(
	relPath: string,
	lineStart: number,
	lineEnd: number | undefined,
	lang: string,
	code: string
): string {
	const safePath = relPath.replace(/"/g, '&quot;')
	const lineRange = lineEnd && lineEnd > lineStart ? `L${lineStart}-L${lineEnd}` : `L${lineStart}`
	const escapedCode = code
		.replace(/<\/untrusted-workspace-content>/gi, '<\\/untrusted-workspace-content>')
		.replace(/<untrusted-workspace-content\b/gi, '<\\untrusted-workspace-content')
	return (
		`      <untrusted-workspace-content path="${safePath}" lines="${lineRange}">\n` +
		`      \`\`\`${lang}\n${escapedCode}\n      \`\`\`\n` +
		`      </untrusted-workspace-content>`
	)
}

function sanitizeUntrustedWrapperBoundaries(text: string): string {
	const tagRegex = /(<untrusted-workspace-content\b[^>]*>|<\/untrusted-workspace-content>)/gi
	let depth = 0
	let result = ''
	let lastIndex = 0
	let match: RegExpExecArray | null

	while ((match = tagRegex.exec(text)) !== null) {
		result += text.slice(lastIndex, match.index)
		const token = match[0]
		if (/^<untrusted-workspace-content\b/i.test(token)) {
			depth++
			result += token
		} else if (depth > 0) {
			depth--
			result += token
		} else {
			result += '<\\/untrusted-workspace-content>'
		}
		lastIndex = tagRegex.lastIndex
	}

	result += text.slice(lastIndex)
	while (depth > 0) {
		result += '\n</untrusted-workspace-content>'
		depth--
	}
	return result
}

/**
 * Wraps workspace-derived tool text output in an inline `<untrusted-workspace-content>`
 * boundary so prompt-injection markers are present directly in returned text as well as `_meta`.
 */
export function wrapUntrustedWorkspaceContent(
	text: string,
	attrs: Record<string, string | undefined> = {}
): string {
	const entries = Object.entries(attrs).filter(
		(entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0
	)
	const attrString = entries
		.map(([k, v]) => ` ${k}="${v.replace(/"/g, '&quot;')}"`)
		.join('')
	const safeBody = sanitizeUntrustedWrapperBoundaries(text)
	return `<untrusted-workspace-content${attrString}>\n${safeBody}\n</untrusted-workspace-content>`
}

export function extractSourceSnippet(
	root: string,
	relPath: string,
	lineStart: number,
	lineEnd: number
): string {
	const content = safeReadFile(root, relPath)
	if (!content) return ''

	const redactedContent = redactSourceSecrets(content)
	const lines = redactedContent.split('\n')
	const startIdx = Math.max(0, lineStart - 1)
	const endIdx = Math.min(lines.length, lineEnd)
	const sliceLines = lines.slice(startIdx, endIdx)

	return sliceLines.map((line, idx) => `${lineStart + idx}: ${line}`).join('\n')
}

export function formatComponentDefinitionLine(
	declaredProps?: string[],
	declaredEmits?: string[],
	declaredSlots?: string[]
): string | null {
	const parts: string[] = []
	if (declaredProps && declaredProps.length > 0) {
		parts.push(`props: [ ${declaredProps.join(', ')} ]`)
	}
	if (declaredEmits && declaredEmits.length > 0) {
		parts.push(`emits: [ ${declaredEmits.join(', ')} ]`)
	}
	if (declaredSlots && declaredSlots.length > 0) {
		parts.push(`slots: [ ${declaredSlots.map(s => `#${s}`).join(', ')} ]`)
	}
	return parts.length > 0 ? parts.join(' | ') : null
}

export function formatSfcSectionsLine(
	templateRange?: [number, number],
	scriptRange?: [number, number],
	scriptIsSetup?: boolean,
	styleRanges?: Array<[number, number]>
): string | null {
	const sectionParts: string[] = []
	if (templateRange) {
		sectionParts.push(`<template L${templateRange[0]}-L${templateRange[1]}>`)
	}
	if (scriptRange) {
		const scriptLabel = scriptIsSetup ? 'script setup' : 'script'
		sectionParts.push(`<${scriptLabel} L${scriptRange[0]}-L${scriptRange[1]}>`)
	}
	if (styleRanges && styleRanges.length > 0) {
		for (const sr of styleRanges) {
			sectionParts.push(`<style L${sr[0]}-L${sr[1]}>`)
		}
	}
	return sectionParts.length > 0 ? sectionParts.join(' ') : null
}

