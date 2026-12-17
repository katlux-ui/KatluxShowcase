import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { handleQuery } from '../src/tools/query.js'
import { handleGetEncryption } from '../src/tools/getEncryption.js'
import { handleGetMigration } from '../src/tools/getMigration.js'
import { handleValidateCode } from '../src/tools/validateCode.js'

describe('Katlux MCP Helper — Code & Encrypted Data Migrations', () => {
	describe('katlux_query migration:code', () => {
		it('returns versioned code migration guide synced with CHANGELOG.md', () => {
			const res = handleQuery({ query: 'migration:code' })
			expect(res.isError).toBeUndefined()
			const text = res.content[0].text
			expect(text).toContain('[migration:code]')
			expect(text).toContain('0.2.0-alpha')
			expect(text).toContain('0.3.0-alpha')
			expect(text).toContain('unreleased')
			expect(text).toContain('KDatePicker')
			expect(text).toContain('definedDays')
			expect(text).toContain('KMultiTabs')

			const changelog = readFileSync(resolve(process.cwd(), 'CHANGELOG.md'), 'utf-8')
			expect(changelog).toContain('[0.2.0-alpha]')
			expect(changelog).toContain('[0.3.0-alpha]')
			expect(changelog).toContain('[Unreleased]')
		})

		it('supports version, kind, and symbol filters on migration:code', () => {
			const verRes = handleQuery({ query: 'migration:code', filter: '0.2.0-alpha', format: 'json' })
			expect(verRes.isError).toBeUndefined()
			const verPayload = JSON.parse(verRes.content[0].text)
			expect(verPayload.domain).toBe('migration')
			expect(verPayload.result.versions).toHaveLength(1)
			expect(verPayload.result.versions[0].version).toBe('0.2.0-alpha')

			const symRes = handleQuery({ query: 'migration:code', filter: 'KDatatable', format: 'json' })
			expect(symRes.isError).toBeUndefined()
			const symPayload = JSON.parse(symRes.content[0].text)
			expect(symPayload.result.totalEntries).toBeGreaterThanOrEqual(2)
			expect(
				symPayload.result.versions.some((v: { entries: Array<{ symbol: string }> }) =>
					v.entries.some(e => e.symbol === 'KDatatable')
				)
			).toBe(true)
			expect(
				symPayload.result.versions.every((v: { entries: Array<Record<string, unknown>> }) =>
					v.entries.every(e => JSON.stringify(e).toLowerCase().includes('kdatatable'))
				)
			).toBe(true)

			const kindRes = handleQuery({ query: 'migration:code@0.3.0-alpha', filter: 'slot', format: 'json' })
			expect(kindRes.isError).toBeUndefined()
			const kindPayload = JSON.parse(kindRes.content[0].text)
			expect(kindPayload.result.versions[0].entries.some((e: { kind: string; symbol: string }) => e.kind === 'slot' && e.symbol === 'KLayout')).toBe(true)
		})

		it('returns migration overview for prefixless "migration" and helpful error for unmatched filters', () => {
			const overviewRes = handleQuery({ query: 'migration' })
			expect(overviewRes.isError).toBeUndefined()
			expect(overviewRes.content[0].text).toContain('[migration]')
			expect(overviewRes.content[0].text).toContain('migration:code')
			expect(overviewRes.content[0].text).toContain('migration:encryption')

			const missingRes = handleGetMigration({ target: 'code', filter: 'NonExistentSymbolXYZ' })
			expect(missingRes.isError).toBe(true)
			expect(missingRes.content[0].text).toContain('No code migration entries matched')
		})
	})

	describe('katlux_query migration:encryption & crypto:migration', () => {
		it('returns step-by-step encrypted data migration recipe for migration:encryption and crypto:migration', () => {
			for (const query of ['migration:encryption', 'crypto:migration', 'crypto:reencryptDataset', 'migration:reencryptDataset']) {
				const res = handleQuery({ query })
				expect(res.isError).toBeUndefined()
				const text = res.content[0].text
				expect(text).toContain('Encrypted Data Migration Recipe')
				expect(text).toContain('Inspect Envelope Version, KDF & AAD Metadata')
				expect(text).toContain('CKeyManager')
				expect(text).toContain('reencryptDataset')
				expect(text).toContain('dryRun: true')
				expect(text).toContain('CSearchIndex')
				expect(text).toContain('KatluxIndexedDB')
				expect(text).toContain('CIndexedDBCache')
				expect(text).toContain('RequestQueue')
			}
		})

		it('returns structured JSON steps covering all 5 migration phases and supports filtering', () => {
			const jsonRes = handleQuery({ query: 'crypto:migration', format: 'json' })
			expect(jsonRes.isError).toBeUndefined()
			const parsed = JSON.parse(jsonRes.content[0].text)
			expect(parsed.domain).toBe('crypto')
			expect(parsed.result.topic).toBe('encryption')
			expect(parsed.result.migrationDomain).toBe('encryption')
			expect(parsed.result.steps).toHaveLength(5)
			expect(parsed.result.steps.map((s: { id: string }) => s.id)).toEqual([
				'envelope-inspection',
				'key-rotation',
				'batch-reencryption',
				'blind-index-retokenization',
				'indexeddb-and-cache-migration'
			])

			const directStep = handleGetEncryption({ topic: 'migration', section: 'examples' })
			expect(directStep.isError).toBeUndefined()
			const stepData = JSON.parse(directStep.content[0].text)
			expect(stepData.steps.every((s: { codeExample?: string }) => Boolean(s.codeExample))).toBe(true)

			const filtered = handleQuery({ query: 'migration:encryption', filter: 'CSearchIndex' })
			expect(filtered.isError).toBeUndefined()
			expect(filtered.content[0].text).toContain('blind-index-retokenization')
			expect(filtered.content[0].text).not.toContain('envelope-inspection')
		})
	})

	describe('katlux_validate_code manifest-backed deprecation diagnostics', () => {
		it('flags deprecated/removed components, props, events, types, and CSS tokens with exact replacements', () => {
			const snippet = `<template lang="pug">
MultiTabs(v-model="groups")
KDatePicker(:calendarDefinedDays="defined" @change="onDate")
KDatatable(:dataProvider="dp" @page-change="onPage")
</template>

<script setup lang="ts">
import type { MultiTabsTab, CompatRef } from '@katlux/toolkit'
const tab: MultiTabsTab = { id: '1', title: 'One' }
</script>

<style lang="scss" scoped>
.badge {
  color: var(--k-color-success);
  background: var(--k-bg-surface);
}
</style>`

			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			const messages = result.issues.map((i: { message: string }) => i.message)

			expect(messages.some((m: string) => m.includes('<MultiTabs>') && m.includes('KMultiTabs'))).toBe(true)
			expect(messages.some((m: string) => m.includes('calendarDefinedDays') && m.includes('definedDays'))).toBe(true)
			expect(messages.some((m: string) => m.includes('@change') && m.includes('@update:modelValue'))).toBe(true)
			expect(messages.some((m: string) => m.includes('@page-change') && m.includes('@update:currentPage'))).toBe(true)
			expect(messages.some((m: string) => m.includes('MultiTabsTab') && m.includes('KMultiTabsTab'))).toBe(true)
			expect(messages.some((m: string) => m.includes('CompatRef'))).toBe(true)
			expect(messages.some((m: string) => m.includes('--k-color-success') && m.includes('--success-color'))).toBe(true)
			expect(messages.some((m: string) => m.includes('--k-bg-surface') && m.includes('--background-color'))).toBe(true)
		})

		it('does not flag valid KGantt startDate/endDate props as deprecated', () => {
			const snippet = `<template lang="pug">
KGantt(:dataProvider="ganttProvider" :columns="columns" :startDate="start" :endDate="end")
</template>`
			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			expect(result.valid).toBe(true)
			expect(result.issueCount).toBe(0)
		})
	})
})
