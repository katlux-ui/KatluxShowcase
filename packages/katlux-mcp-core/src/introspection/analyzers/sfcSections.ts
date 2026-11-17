/**
 * Shared Vue SFC top-level block boundary parser (<template>, <script>, <style>).
 */

export interface ISfcBlock {
	tag: 'template' | 'script' | 'style'
	attrs: string
	body: string
	startOffset: number
	endOffset: number
	bodyStartOffset: number
	lineStart: number
	lineEnd: number
	isSetup?: boolean
}

export interface ISfcSections {
	template?: ISfcBlock
	scripts: ISfcBlock[]
	primaryScript?: ISfcBlock
	styles: ISfcBlock[]
	templateRange?: [number, number]
	scriptRange?: [number, number]
	scriptIsSetup?: boolean
	styleRanges?: Array<[number, number]>
}

function lineNumberAt(content: string, offset: number): number {
	let lines = 1
	for (let i = 0; i < offset && i < content.length; i++) {
		if (content.charCodeAt(i) === 10) lines++
	}
	return lines
}

function findMatchingTemplateClose(content: string, searchStart: number, isPug: boolean): number {
	if (isPug) {
		return content.indexOf('</template>', searchStart)
	}

	const tagRe = /<!--[\s\S]*?-->|<\/template\s*>|<template(?:\s[^>]*)?>/gi
	tagRe.lastIndex = searchStart
	let depth = 1
	let m: RegExpExecArray | null
	while ((m = tagRe.exec(content)) !== null) {
		const tok = m[0]
		if (tok.startsWith('<!--')) continue
		if (tok.toLowerCase().startsWith('</template')) {
			depth--
			if (depth === 0) return m.index
		} else {
			depth++
		}
	}
	return -1
}

/**
 * Parses top-level <template>, <script>, and <style> blocks with 1-based line ranges.
 */
export function extractSfcSections(content: string): ISfcSections {
	let template: ISfcBlock | undefined
	const scripts: ISfcBlock[] = []
	const styles: ISfcBlock[] = []

	let pos = 0
	const topTagRe = /<!--[\s\S]*?-->|<(template|script|style)(\s[^>]*)?>/gi

	while (pos < content.length) {
		topTagRe.lastIndex = pos
		const m = topTagRe.exec(content)
		if (!m) break
		if (m[0].startsWith('<!--')) {
			pos = m.index + m[0].length
			continue
		}

		const tag = m[1].toLowerCase() as 'template' | 'script' | 'style'
		const attrs = m[2] || ''
		const startOffset = m.index
		const bodyStartOffset = startOffset + m[0].length

		let closeIdx = -1
		let closeLen = 0

		if (tag === 'template') {
			const isPug = /lang\s*=\s*["']pug["']/i.test(attrs)
			closeIdx = findMatchingTemplateClose(content, bodyStartOffset, isPug)
			if (closeIdx !== -1) {
				const closeEnd = content.indexOf('>', closeIdx)
				closeLen = closeEnd !== -1 ? closeEnd - closeIdx + 1 : '</template>'.length
			}
		} else {
			const closeTag = `</${tag}>`
			const closeRe = new RegExp(`<\\/${tag}\\s*>`, 'i')
			const slice = content.slice(bodyStartOffset)
			const cm = closeRe.exec(slice)
			if (cm) {
				closeIdx = bodyStartOffset + cm.index
				closeLen = cm[0].length
			} else {
				const rawIdx = content.indexOf(closeTag, bodyStartOffset)
				if (rawIdx !== -1) {
					closeIdx = rawIdx
					closeLen = closeTag.length
				}
			}
		}

		if (closeIdx === -1) {
			pos = bodyStartOffset
			continue
		}

		const endOffset = closeIdx + closeLen
		const block: ISfcBlock = {
			tag,
			attrs,
			body: content.slice(bodyStartOffset, closeIdx),
			startOffset,
			endOffset,
			bodyStartOffset,
			lineStart: lineNumberAt(content, startOffset),
			lineEnd: lineNumberAt(content, Math.max(startOffset, endOffset - 1))
		}

		if (tag === 'template') {
			if (!template) template = block
		} else if (tag === 'script') {
			block.isSetup = /\bsetup\b/.test(attrs)
			scripts.push(block)
		} else {
			styles.push(block)
		}

		pos = endOffset
	}

	const primaryScript = scripts.find(s => s.isSetup) ?? scripts[0]

	return {
		template,
		scripts,
		primaryScript,
		styles,
		templateRange: template ? [template.lineStart, template.lineEnd] : undefined,
		scriptRange: primaryScript ? [primaryScript.lineStart, primaryScript.lineEnd] : undefined,
		scriptIsSetup: primaryScript ? Boolean(primaryScript.isSetup) : undefined,
		styleRanges: styles.length > 0 ? styles.map(s => [s.lineStart, s.lineEnd]) : undefined
	}
}

/**
 * Replaces non-script (<template> and <style>) sections of a .vue SFC with spaces
 * while preserving newlines so character offsets and 1-based line numbers remain exact.
 */
export function blankNonScriptSfcBlocks(content: string): string {
	const sections = extractSfcSections(content)
	const rangesToBlank: Array<{ start: number; end: number }> = []
	if (sections.template) {
		rangesToBlank.push({ start: sections.template.startOffset, end: sections.template.endOffset })
	}
	for (const st of sections.styles) {
		rangesToBlank.push({ start: st.startOffset, end: st.endOffset })
	}
	if (rangesToBlank.length === 0) return content

	rangesToBlank.sort((a, b) => a.start - b.start)
	let out = ''
	let cursor = 0
	for (const r of rangesToBlank) {
		if (r.start > cursor) {
			out += content.slice(cursor, r.start)
		}
		if (r.end > r.start) {
			out += content.slice(r.start, r.end).replace(/[^\n]/g, ' ')
			cursor = r.end
		}
	}
	if (cursor < content.length) {
		out += content.slice(cursor)
	}
	return out
}

