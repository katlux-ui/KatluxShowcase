import { describe, it, expect } from 'vitest'
import { handleValidateCode } from '../src/tools/validateCode.js'

describe('Katlux MCP Code Validator', () => {
	it('passes clean, idiomatic Katlux code', () => {
		const snippet = `
<template lang="pug">
KPanel(title="Dashboard")
  KDatatable(:dataProvider="provider" :visibleFields="['id', 'name']")
</template>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
}
</style>
`
		const res = handleValidateCode({ code: snippet })
		const result = JSON.parse(res.content[0].text)
		expect(result.valid).toBe(true)
		expect(result.issueCount).toBe(0)
	})

	it('flags inline styles with error severity', () => {
		const snippet = `KButton(style="margin-top: 10px") Click`
		const res = handleValidateCode({ code: snippet })
		const result = JSON.parse(res.content[0].text)
		expect(result.valid).toBe(false)
		expect(result.issues.some((i: { message: string }) => i.message.includes('Inline style'))).toBe(true)
	})

	it('flags hardcoded hex colors with token recommendations', () => {
		const snippet = `
.card {
  background-color: #3b82f6;
}
`
		const res = handleValidateCode({ code: snippet })
		const result = JSON.parse(res.content[0].text)
		expect(result.issues.some((i: { message: string }) => i.message.includes('Hardcoded hex color'))).toBe(true)
		expect(result.issues[0].suggestion).toContain('var(--')
	})

	it('flags deep relative imports', () => {
		const snippet = `import { useKatluxForm } from '../../../../composables/useKatluxForm'`
		const res = handleValidateCode({ code: snippet })
		const result = JSON.parse(res.content[0].text)
		expect(result.valid).toBe(false)
		expect(result.issues.some((i: { message: string }) => i.message.includes('Deep relative import'))).toBe(true)
	})

	it('flags :loading prop on KButton and suggests :busy', () => {
		const snippet = `KButton(:loading="isSaving") Save`
		const res = handleValidateCode({ code: snippet })
		const result = JSON.parse(res.content[0].text)
		expect(result.valid).toBe(false)
		expect(result.issues.some((i: { message: string }) => i.message.includes('":busy"'))).toBe(true)
	})

	it('flags KDatatable without :dataProvider', () => {
		const snippet = `KDatatable(:columns="columns")`
		const res = handleValidateCode({ code: snippet })
		const result = JSON.parse(res.content[0].text)
		expect(result.valid).toBe(false)
		expect(result.issues.some((i: { message: string }) => i.message.includes(':dataProvider'))).toBe(true)
	})
})
