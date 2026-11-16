/**
 * Output truncation, untrusted-content framing, and source snippet formatting helpers.
 */

import { safeReadFile } from '../../utils/pathConfinement.js'
import { redactSourceSecrets } from '../../introspection/redact.js'

// Approximate character budget for ~800 tokens
export const MAX_TEXT_CHARS = 3400

/**
 * Truncates text at the nearest line boundary before maxChars without splitting words or mid-lines.
 * Automatically closes unclosed markdown code blocks (```) and appends an actionable narrowing/pagination hint.
 */
export function truncateAtLineBoundary(text: string, maxChars: number, hint?: string): string {
	if (text.length <= maxChars) {
		return text
	}

	// Find the last newline character at or before maxChars
	let sliceEnd = text.lastIndexOf('\n', maxChars)
	if (sliceEnd <= 0) {
		sliceEnd = maxChars
	}

	let truncated = text.slice(0, sliceEnd).trimEnd()

	// Check if there is an unclosed markdown code fence (odd number of ```)
	const codeFenceMatches = truncated.match(/```/g)
	if (codeFenceMatches && codeFenceMatches.length % 2 !== 0) {
		truncated += '\n```'
	}

	// Ensure any open untrusted-workspace-content wrapper is closed when truncated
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

/**
 * Formats an extracted workspace source snippet inside an explicit untrusted-content
 * boundary, escaping any embedded closing tag to prevent delimiter breakout.
 */
export function formatUntrustedSourceSnippet(
	relPath: string,
	lineStart: number,
	lineEnd: number | undefined,
	lang: 'vue' | 'ts',
	code: string
): string {
	const safePath = relPath.replace(/"/g, '&quot;')
	const lineRange = lineEnd && lineEnd > lineStart ? `L${lineStart}-L${lineEnd}` : `L${lineStart}`
	const escapedCode = code.replace(/<\/untrusted-workspace-content>/gi, '<\\/untrusted-workspace-content>')
	return (
		`      <untrusted-workspace-content path="${safePath}" lines="${lineRange}">\n` +
		`      \`\`\`${lang}\n${escapedCode}\n      \`\`\`\n` +
		`      </untrusted-workspace-content>`
	)
}

/**
 * Extracts source code snippet for a line range and applies redaction.
 */
export function extractSourceSnippet(
	root: string,
	relPath: string,
	lineStart: number,
	lineEnd: number
): string {
	const content = safeReadFile(root, relPath)
	if (!content) return ''

	// Redact full content prior to slicing so multi-line secrets (e.g. PEM private keys)
	// are caught even when a snippet starts or ends mid-block, while preserving line numbers.
	const redactedContent = redactSourceSecrets(content)
	const lines = redactedContent.split('\n')
	const startIdx = Math.max(0, lineStart - 1)
	const endIdx = Math.min(lines.length, lineEnd)
	const sliceLines = lines.slice(startIdx, endIdx)

	const formatted = sliceLines.map((line, idx) => {
		const currentLineNum = lineStart + idx
		return `${currentLineNum}: ${line}`
	})

	return formatted.join('\n')
}

/**
 * Formats component definition metadata (declaredProps, declaredEmits, declaredSlots) into a compact string.
 */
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

