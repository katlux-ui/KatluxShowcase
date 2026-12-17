import { describe, expect, it } from 'vitest'
import { handleScaffold } from '../src/tools/scaffold/index.js'
import { handleValidateCode } from '../src/tools/validateCode.js'

function assertValidScaffold(code: string, label: string, format: 'pug' | 'html' = 'pug') {
	const res = handleValidateCode({ code })
	const parsed = JSON.parse(res.content[0].text)
	expect(parsed.valid, `${label} valid`).toBe(true)
	if (format === 'pug') {
		expect(parsed.issues, `${label} had issues: ${JSON.stringify(parsed.issues)}`).toEqual([])
		expect(parsed.issueCount, `${label} issueCount`).toBe(0)
	} else {
		const unexpected = parsed.issues.filter(
			(i: { severity: string; message: string }) =>
				!(i.severity === 'warning' && i.message.includes('<template lang="pug">'))
		)
		expect(unexpected, `${label} had unexpected issues: ${JSON.stringify(unexpected)}`).toEqual([])
	}
}

describe('katlux_scaffold -> katlux_validate_code round-trip compliance', () => {
	const pageTemplates = [
		'datatable-page',
		'form-with-validation',
		'tree-explorer',
		'chart-dashboard',
		'empty-page',
		'datatable-with-filters',
		'datatable-bulk-actions',
		'modal-crud-form',
		'tree-master-detail'
	] as const

	const formats = ['pug', 'html'] as const
	const densities = ['minimal', 'full'] as const

	for (const template of pageTemplates) {
		for (const format of formats) {
			for (const density of densities) {
				it(`validates page scaffold: ${template} (${format}, ${density})`, () => {
					const res = handleScaffold({
						kind: 'page',
						template,
						entityName: 'Customer',
						format,
						density
					})
					expect(res.isError).toBeUndefined()
					assertValidScaffold(res.content[0].text, `page:${template}:${format}:${density}`, format)
				})
			}
		}
	}

	const componentCases: Array<{ component: string; variant?: string }> = [
		{ component: 'KButton' },
		{ component: 'KDatatable' },
		{ component: 'KModal' },
		{ component: 'KTextbox' },
		{ component: 'KDropdown' },
		{ component: 'KDatePicker' },
		{ component: 'KTree' },
		{ component: 'KPanel' },
		{ component: 'KGrid' }
	]

	for (const { component, variant } of componentCases) {
		for (const format of formats) {
			for (const density of densities) {
				it(`validates component scaffold: ${component} (${format}, ${density})`, () => {
					const res = handleScaffold({
						kind: 'component',
						component,
						variant,
						format,
						density
					})
					expect(res.isError).toBeUndefined()
					assertValidScaffold(res.content[0].text, `component:${component}:${format}:${density}`, format)
				})
			}
		}
	}

	const presetComponents = ['KButton', 'KTextbox', 'KModal', 'KDatatable', 'KPanel']
	for (const component of presetComponents) {
		for (const format of formats) {
			for (const density of densities) {
				it(`validates preset-component scaffold: ${component} (${format}, ${density})`, () => {
					const res = handleScaffold({
						kind: 'preset-component',
						component,
						presetName: 'my-preset',
						format,
						density
					})
					expect(res.isError).toBeUndefined()
					assertValidScaffold(
						res.content[0].text,
						`preset-component:${component}:${format}:${density}`,
						format
					)
				})
			}
		}
	}

})
