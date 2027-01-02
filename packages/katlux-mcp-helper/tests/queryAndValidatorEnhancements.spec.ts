import { describe, it, expect } from 'vitest'
import { detectDomain, handleQuery } from '../src/tools/query.js'
import { handleValidateCode } from '../src/tools/validateCode.js'

describe('Decision-Complete Query Responses, Fuzzy Domain Resolution & Validator Fix Hints', () => {
	describe('decision-complete katlux_query responses', () => {
		it('includes anti-hallucination constraint header and linked type signatures in component responses', () => {
			const res = handleQuery({ query: 'component:KDatatable' })
			expect(res.isError).toBeUndefined()
			const text = res.content[0].text

			expect(text).toContain('Rules: Zero-Import')
			expect(text).toContain(':dataProvider')
			expect(text).toContain('<template lang="pug"> + Tabs')
			expect(text).toContain('Linked Types:')
			expect(text).toContain('ADataProvider (@katlux/providers):')
			expect(text).toContain('IDataFilter (@katlux/providers):')
			expect(text).toContain('IDataSort (@katlux/providers):')
		})

		it('includes anti-hallucination constraint header and capped linked type signatures in provider responses', () => {
			const res = handleQuery({ query: 'provider:CFlatClientDataProvider' })
			expect(res.isError).toBeUndefined()
			const text = res.content[0].text

			expect(text).toContain('Rules: Zero-Import in Vue SFCs')
			expect(text).toContain(':dataProvider="provider"')
			expect(text).toContain('<template lang="pug"> + Tabs')
			expect(text).toContain('Linked Types:')
			expect(text).toContain('IBatchLoadedEvent (@katlux/providers):')
			expect(text).toContain('IProviderEncryptionOptions (@katlux/providers):')
			expect(text).toContain('query type:IProviderEncryptionOptions')
			expect(text).toContain('ECacheStrategy (@katlux/providers):')
		})

		it('keeps compact responses token-bounded with >= 30% savings vs pretty JSON across components and providers', () => {
			for (const q of ['component:KDatatable', 'component:KButton', 'provider:CFlatClientDataProvider']) {
				const compact = handleQuery({ query: q })
				const json = handleQuery({ query: q, format: 'json' })
				expect(compact.isError).toBeUndefined()
				expect(json.isError).toBeUndefined()

				const savingsPct =
					((json.content[0].text.length - compact.content[0].text.length) / json.content[0].text.length) * 100
				expect(savingsPct).toBeGreaterThanOrEqual(30)
			}
		})

		it('narrows linked types when a component filter is provided', () => {
			const res = handleQuery({ query: 'component:KDatatable', filter: 'sort' })
			expect(res.isError).toBeUndefined()
			const text = res.content[0].text
			expect(text).toContain('Rules: Zero-Import')
			expect(text).toContain('IDataSort (@katlux/providers):')
			expect(text).not.toContain('IDataFilter (@katlux/providers):')
		})
	})

	describe('detectDomain synonym and Levenshtein fuzzy auto-resolution', () => {
		it('resolves prefix synonyms and minor prefix typos', () => {
			expect(detectDomain('dataprovider:CFlatClientDataProvider')).toEqual({
				domain: 'provider',
				value: 'CFlatClientDataProvider'
			})
			expect(detectDomain('ui:KButton')).toEqual({
				domain: 'component',
				value: 'KButton'
			})
			expect(detectDomain('theme:modern')).toEqual({
				domain: 'preset',
				value: 'modern'
			})
			expect(detectDomain('componet:KDatatable')).toEqual({
				domain: 'component',
				value: 'KDatatable'
			})
			expect(detectDomain('providr:CFlatClientDataProvider')).toEqual({
				domain: 'provider',
				value: 'CFlatClientDataProvider'
			})
		})

		it('auto-resolves near-miss component names, kebab-case variants, and UI synonyms', () => {
			const cases: Array<[string, string]> = [
				['KDatatble', 'KDatatable'],
				['k-date-picker', 'KDatePicker'],
				['datagrid', 'KDatatable'],
				['dialog', 'KModal'],
				['datepicker', 'KDatePicker'],
				['component:KCombox', 'KCombobox']
			]
			for (const [query, expected] of cases) {
				const res = handleQuery({ query, format: 'json' })
				expect(res.isError, `query="${query}" failed`).toBeUndefined()
				const parsed = JSON.parse(res.content[0].text)
				expect(parsed.domain).toBe('component')
				expect(parsed.result.name).toBe(expected)
			}
		})

		it('auto-resolves near-miss provider, type, composable, token, crypto, and prop queries', () => {
			const clientProv = handleQuery({ query: 'CFlatClentDataProvider', format: 'json' })
			expect(clientProv.isError).toBeUndefined()
			expect(JSON.parse(clientProv.content[0].text).result.name).toBe('CFlatClientDataProvider')

			const serverProv = handleQuery({ query: 'CAPIFlatServerProvider', format: 'json' })
			expect(serverProv.isError).toBeUndefined()
			expect(JSON.parse(serverProv.content[0].text).result.name).toBe('CAPIFlatServerDataProvider')

			const serverSyn = handleQuery({ query: 'server-provider', format: 'json' })
			expect(serverSyn.isError).toBeUndefined()
			expect(JSON.parse(serverSyn.content[0].text).result.name).toBe('CAPIFlatServerDataProvider')

			const typeTypo = handleQuery({ query: 'IDatFilter', format: 'json' })
			expect(typeTypo.isError).toBeUndefined()
			expect(JSON.parse(typeTypo.content[0].text).result.name).toBe('IDataFilter')

			const compTypo = handleQuery({ query: 'useDataProvidr', format: 'json' })
			expect(compTypo.isError).toBeUndefined()
			expect(JSON.parse(compTypo.content[0].text).result.name).toBe('useDataProvider')

			const tokenSyn = handleQuery({ query: 'colors', format: 'json' })
			expect(tokenSyn.isError).toBeUndefined()
			expect(JSON.parse(tokenSyn.content[0].text).result.category).toBe('color')

			const cryptoSyn = handleQuery({ query: 'aes-gcm', format: 'json' })
			expect(cryptoSyn.isError).toBeUndefined()
			expect(JSON.parse(cryptoSyn.content[0].text).result.provider).toBe('CWebCryptoEncryptionProvider')

			const propTypo = handleQuery({ query: 'KDatatble.virtulScroll', format: 'json' })
			expect(propTypo.isError).toBeUndefined()
			const propPayload = JSON.parse(propTypo.content[0].text)
			expect(propPayload.domain).toBe('prop')
			expect(propPayload.result.component).toBe('KDatatable')
			expect(propPayload.result.prop).toBe('virtualScroll')
		})

		it('rejects completely unrelated bogus queries without false fuzzy matches', () => {
			expect(detectDomain('CompletelyBogusUnknownThingXYZ99')).toBeNull()
			expect(detectDomain('TotallyUnknownQuery999')).toBeNull()
			const errRes = handleQuery({ query: 'type:NonExistentType12345' })
			expect(errRes.isError).toBe(true)
		})
	})

	describe('katlux_validate_code exact drop-in replacement fix hints', () => {
		it('emits Zero-Import drop-in replacements for top-level Katlux value imports while allowing import type', () => {
			const snippet = `<template lang="pug">
KDatatable(:dataProvider="dp")
</template>

<script setup lang="ts">
import { KDatatable, KButton } from '@katlux/toolkit'
import { CAPIFlatServerDataProvider, type IDataFilter } from '@katlux/providers'
import type { IDataSort } from '@katlux/providers'

const dp = new CAPIFlatServerDataProvider({ url: '/api/items' })
</script>`

			const res = handleValidateCode({ code: snippet })
			const parsed = JSON.parse(res.content[0].text)
			expect(parsed.valid).toBe(false)

			const compImportIssue = parsed.issues.find((i: { message: string }) => i.message.includes('KDatatable, KButton'))
			expect(compImportIssue).toBeDefined()
			expect(compImportIssue.replacement).toContain('Remove auto-imported Katlux import')

			const mixedImportIssue = parsed.issues.find((i: { message: string }) =>
				i.message.includes('CAPIFlatServerDataProvider')
			)
			expect(mixedImportIssue).toBeDefined()
			expect(mixedImportIssue.replacement).toBe("import type { IDataFilter } from '@katlux/providers'")

			expect(parsed.issues.some((i: { message: string }) => i.message.includes('IDataSort'))).toBe(false)
		})

		it('emits exact :dataProvider + provider replacement snippets for :rows/:items/:data on DataProvider components', () => {
			const pugSnippet = `<template lang="pug">
KDatatable(:rows="users")
KTree(:data="treeNodes")
</template>`
			const pugRes = handleValidateCode({ code: pugSnippet })
			const pugParsed = JSON.parse(pugRes.content[0].text)
			expect(pugParsed.valid).toBe(false)

			const rowsIssue = pugParsed.issues.find((i: { message: string }) => i.message.includes('":rows"'))
			expect(rowsIssue).toBeDefined()
			expect(rowsIssue.replacement).toContain(':dataProvider="dataProvider"')
			expect(rowsIssue.replacement).toContain('new CFlatClientDataProvider({ dataset: users })')

			const treeDataIssue = pugParsed.issues.find((i: { message: string }) => i.message.includes('":data"'))
			expect(treeDataIssue).toBeDefined()
			expect(treeDataIssue.replacement).toContain(':dataProvider="dataProvider"')
			expect(treeDataIssue.replacement).toContain('new CTreeClientDataProvider({ dataset: treeNodes })')

			const htmlSnippet = `<template lang="pug">
KCombobox(:dataProvider="dp" labelField="name")
</template>`
			expect(JSON.parse(handleValidateCode({ code: htmlSnippet }).content[0].text).valid).toBe(true)

			const comboboxItems = `<template>
  <KCombobox :items="options" labelField="name" />
</template>`
			const comboParsed = JSON.parse(handleValidateCode({ code: comboboxItems }).content[0].text)
			const itemsIssue = comboParsed.issues.find((i: { message: string }) => i.message.includes('":items"'))
			expect(itemsIssue).toBeDefined()
			expect(itemsIssue.replacement).toContain(':dataProvider="dataProvider"')
			expect(itemsIssue.replacement).toContain('new CFlatClientDataProvider({ dataset: options })')
		})

		it('emits exact Pug drop-in replacements for raw HTML <template> and HTML Katlux tags', () => {
			const sfcSnippet = `<template>
  <KButton type="primary" @click="save">Save</KButton>
</template>`
			const sfcParsed = JSON.parse(handleValidateCode({ code: sfcSnippet }).content[0].text)
			expect(sfcParsed.valid).toBe(true)
			const rawTplIssue = sfcParsed.issues.find((i: { message: string }) => i.message.includes('Raw HTML <template>'))
			expect(rawTplIssue).toBeDefined()
			expect(rawTplIssue.severity).toBe('warning')
			expect(rawTplIssue.replacement).toContain('<template lang="pug">')
			expect(rawTplIssue.replacement).toContain('KButton(type="primary" @click="save") Save')

			const tagOnlyRes = handleValidateCode({ code: '<KDatatable :dataProvider="dp" />' })
			const tagOnlyParsed = JSON.parse(tagOnlyRes.content[0].text)
			const rawTagIssue = tagOnlyParsed.issues.find((i: { message: string }) =>
				i.message.includes('Raw HTML tag <KDatatable>')
			)
			expect(rawTagIssue).toBeDefined()
			expect(rawTagIssue.replacement).toBe('KDatatable(:dataProvider="dp")')
		})

		it('emits exact CSS custom property replacements for hardcoded hex colors in JSON and compact formats', () => {
			const snippet = `<template lang="pug">
KButton(type="primary") Go
</template>

<style lang="scss" scoped>
.banner {
  background-color: #3b82f6;
  color: #ff0000;
}
</style>`
			const jsonParsed = JSON.parse(handleValidateCode({ code: snippet, format: 'json' }).content[0].text)
			const bgIssue = jsonParsed.issues.find((i: { message: string }) => i.message.includes('#3b82f6'))
			expect(bgIssue).toBeDefined()
			expect(bgIssue.replacement).toBe('background-color: var(--primary-500);')

			const colorIssue = jsonParsed.issues.find((i: { message: string }) => i.message.includes('#ff0000'))
			expect(colorIssue).toBeDefined()
			expect(colorIssue.replacement).toBe('color: var(--primary-900);')

			const compactRes = handleValidateCode({ code: snippet, format: 'compact' })
			expect(compactRes.content[0].text).toContain('Fix: background-color: var(--primary-500);')
			expect(compactRes.content[0].text).toContain('Fix: color: var(--primary-900);')
		})
	})
})
