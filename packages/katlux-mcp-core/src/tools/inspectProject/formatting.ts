/**
 * Output truncation, untrusted-content framing, and source snippet formatting helpers.
 */

import { safeReadFile } from '../../utils/pathConfinement.js'
import { redactSourceSecrets } from '../../introspection/redact.js'

export const MAX_TEXT_CHARS = 3400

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

	const suffix = hint
		? `\n… (truncated at ~800 tokens cap) — ${hint}`
		: '\n… (truncated at ~800 tokens cap)'

	return truncated + suffix
}

export function formatUntrustedSourceSnippet(
	relPath: string,
	lineStart: number,
	lineEnd: number | undefined,
	lang: 'vue' | 'ts',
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

