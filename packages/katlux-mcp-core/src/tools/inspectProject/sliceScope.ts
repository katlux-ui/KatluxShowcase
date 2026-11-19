/**
 * Handler for 'slice' scope (bidirectional cross-stack inspection).
 */

import { extname } from 'node:path'
import { collectSliceData } from './sliceCollector.js'
import { renderSliceOutput } from './sliceRenderer.js'
import { extractSourceSnippet, formatUntrustedSourceSnippet } from './formatting.js'
import type { IWorkspaceIndex } from '../../introspection/types.js'

interface IFileLineTarget {
	filePathQuery: string
	startLine: number
	endLine: number
}

function parseFileLineTarget(target: string): IFileLineTarget | null {
	const match = target.trim().match(/^(.+?):L?(\d+)(?:-L?(\d+))?$/i)
	if (!match) return null
	const filePathQuery = match[1].trim()
	const start = parseInt(match[2], 10)
	const end = match[3] ? parseInt(match[3], 10) : start
	if (!filePathQuery || Number.isNaN(start) || start < 1) return null
	if (match[3]) {
		const clampedEnd = Math.min(Math.max(start, end), start + 149)
		return { filePathQuery, startLine: start, endLine: clampedEnd }
	}
	return {
		filePathQuery,
		startLine: Math.max(1, start - 25),
		endLine: start + 25
	}
}

export function handleSlice(
	index: IWorkspaceIndex,
	target: string,
	includeCode: boolean,
	includeGit: boolean,
	limit: number = 10,
	format: 'text' | 'json' = 'text'
): string {
	const fileLine = parseFileLineTarget(target)
	if (fileLine) {
		const queryLower = fileLine.filePathQuery.toLowerCase()
		const allFiles = Array.from(index.files.keys())
		const exact = allFiles.filter(f => f.toLowerCase() === queryLower)
		const suffix = exact.length > 0 ? exact : allFiles.filter(f => f.toLowerCase().endsWith(`/${queryLower}`))
		const matched = suffix.length > 0 ? suffix : allFiles.filter(f => f.toLowerCase().includes(queryLower))

		if (matched.length === 0) {
			return `No project files matched target: "${target}".`
		}

		const targetFiles = matched.slice(0, Math.max(1, limit))
		if (format === 'json') {
			return JSON.stringify(
				{
					target,
					filesCount: targetFiles.length,
					files: targetFiles.map(file => ({
						file,
						startLine: fileLine.startLine,
						endLine: fileLine.endLine,
						code: extractSourceSnippet(index.root, file, fileLine.startLine, fileLine.endLine) ?? null
					}))
				},
				null,
				2
			)
		}

		const lines: string[] = [`[slice] Target: "${target}" — ${targetFiles.length} matched file(s)`]
		for (const file of targetFiles) {
			const code = extractSourceSnippet(index.root, file, fileLine.startLine, fileLine.endLine)
			const lang = extname(file).toLowerCase() === '.vue' ? 'vue' : 'ts'
			if (code) {
				lines.push(formatUntrustedSourceSnippet(file, fileLine.startLine, fileLine.endLine, lang, code))
			} else {
				lines.push(`  ${file} [L${fileLine.startLine}-L${fileLine.endLine}] (no source available)`)
			}
		}
		return lines.join('\n')
	}

	const collected = collectSliceData(index, target)
	if (!collected) {
		return `No project items matched slice target: "${target}".`
	}
	return renderSliceOutput(index, collected, includeCode, includeGit, format, limit)
}

