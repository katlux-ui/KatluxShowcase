import { z } from 'zod'
import type { IValidationIssue, IValidationResult, IComponentDefinition, IMcpToolResult } from '../types.js'
import componentsData from '../data/components.manifest.json' with { type: 'json' }

export const validateCodeSchema = {
	code: z.string().describe('Pug template or Vue single-file component code to validate')
}

export function handleValidateCode(args: { code: string }): IMcpToolResult {
	const code = args.code
	const issues: IValidationIssue[] = []
	const lines = code.split('\n')

	const components = componentsData as Record<string, IComponentDefinition>

	// 1. Audit line-by-line
	lines.forEach((line, index) => {
		const lineNum = index + 1
		const trimmed = line.trim()

		// Rule A: Prohibit inline styling (style="...")
		if (/style\s*=\s*["']/.test(trimmed)) {
			issues.push({
				severity: 'error',
				line: lineNum,
				message: 'Inline style="..." attribute detected. Katlux rules require scoped SCSS styling with CSS custom properties.',
				suggestion: 'Move styles to <style lang="scss" scoped> block and use semantic classes.'
			})
		}

		// Rule B: Prohibit hardcoded hex colors
		const hexMatch = trimmed.match(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/)
		if (hexMatch && !trimmed.startsWith('//') && !trimmed.startsWith('/*')) {
			issues.push({
				severity: 'warning',
				line: lineNum,
				message: `Hardcoded hex color "${hexMatch[0]}" detected. Katlux components must use design tokens.`,
				suggestion: 'Replace with CSS variable, e.g. "var(--primary-500)", "var(--surface-ground)", or "var(--text-color)".'
			})
		}

		// Rule C: Prohibit deep relative imports
		if (/import\s+.*from\s+['"](?:\.\.\/){3,}/.test(trimmed)) {
			issues.push({
				severity: 'error',
				line: lineNum,
				message: 'Deep relative import (../../../...) detected.',
				suggestion: 'Use workspace module aliases like "@katlux/toolkit", "@katlux/providers", or "#toolkit/..." instead.'
			})
		}

		// Rule D: Check for common component prop hallucinations
		if (trimmed.includes('KButton') && /:loading\b/.test(trimmed)) {
			issues.push({
				severity: 'error',
				line: lineNum,
				message: 'KButton does not have a ":loading" prop. The prop name is ":busy".',
				suggestion: 'Change ":loading=..." to ":busy=...".'
			})
		}

		// Rule D2: Warn against scope: 'visible' anti-pattern on bulk actions
		if (/scope\s*:\s*['"]visible['"]/.test(trimmed)) {
			issues.push({
				severity: 'warning',
				line: lineNum,
				message: 'scope: "visible" on bulk actions violates client/server parity. In dataset mode and virtual scrolling, bulk action callbacks receive (rows, isAllSelected, filter).',
				suggestion: 'Handle the isAllSelected flag in the bulk action callback to perform dataset-level operations.'
			})
		}

		if (trimmed.includes('KDatatable') && !trimmed.includes(':dataProvider') && !line.includes('//')) {
			// Check if :dataProvider appears in adjacent lines if multiline
			const block = lines.slice(Math.max(0, index - 2), Math.min(lines.length, index + 8)).join('\n')
			if (!block.includes(':dataProvider')) {
				issues.push({
					severity: 'error',
					line: lineNum,
					message: 'KDatatable is missing required prop ":dataProvider".',
					suggestion: 'Bind an ADataProvider instance using ":dataProvider="myProvider"".'
				})
			}
		}

		if (trimmed.includes('KTree') && !trimmed.includes(':dataProvider') && !line.includes('//') && !trimmed.includes('KTreeView') && !trimmed.includes('KTreePicker')) {
			const block = lines.slice(Math.max(0, index - 2), Math.min(lines.length, index + 8)).join('\n')
			if (!block.includes(':dataProvider') && !block.includes(':data')) {
				issues.push({
					severity: 'error',
					line: lineNum,
					message: 'KTree is missing required prop ":dataProvider".',
					suggestion: 'Bind a CTreeClientDataProvider instance using ":dataProvider="treeProvider"".'
				})
			}
		}

		// Rule E: Component name detection & unknown prop verification
		const compTagMatch = trimmed.match(/^(?:[\w-]+\s*=\s*)?(K[A-Z][a-zA-Z0-9]+)\b(?:\(([^)]*)\))?/)
		if (compTagMatch) {
			const compName = compTagMatch[1]
			const propsString = compTagMatch[2]

			const compDef = components[compName]
			if (compDef && propsString) {
				const knownProps = new Set([
					...compDef.props.map(p => p.name),
					'class', 'id', 'key', 'ref', 'v-model', 'modelValue', 'style',
					'onClick', 'onChange', 'onInput', 'onBlur', 'onFocus',
					// Common Vue directives
					'v-if', 'v-else', 'v-else-if', 'v-for', 'v-show'
				])

				// Parse prop names inside parentheses: foo="bar" :baz="qux" @click="..."
				const propTokens = propsString.match(/(?:[:@v-]?[a-zA-Z0-9_-]+)(?=\s*=|[\s,)])/g) || []
				for (const rawToken of propTokens) {
					if (rawToken.startsWith('@')) continue // Event listener
					const cleanProp = rawToken.replace(/^[:]/, '').replace(/^v-bind:/, '')
					
					// Check for aria- or data-
					if (cleanProp.startsWith('aria-') || cleanProp.startsWith('data-')) continue

					// Normalize camelCase vs kebab-case
					const camelProp = cleanProp.replace(/-([a-z])/g, (_, g) => g.toUpperCase())
					const isKnown = knownProps.has(cleanProp) || knownProps.has(camelProp)

					if (!isKnown && compDef.props.length > 0) {
						issues.push({
							severity: 'warning',
							line: lineNum,
							message: `Unrecognized prop "${cleanProp}" on <${compName}>.`,
							suggestion: `Known props: ${compDef.props.map(p => p.name).join(', ')}`
						})
					}
				}
			}
		}
	})

	const result: IValidationResult = {
		valid: issues.filter(i => i.severity === 'error').length === 0,
		issueCount: issues.length,
		issues
	}

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(result, null, 2)
			}
		]
	}
}
