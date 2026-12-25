import { describe, it, expect } from 'vitest'
import { handleGetComponent } from '../src/tools/getComponent.js'
import { handleListComponents } from '../src/tools/listComponents.js'
import { handleGetProvider } from '../src/tools/getProvider.js'
import { handleListIcons } from '../src/tools/listIcons.js'
import { handleGetTokens } from '../src/tools/getTokens.js'
import { handleLookupProp } from '../src/tools/lookupProp.js'
import { handleGetEncryption } from '../src/tools/getEncryption.js'
import { handleGetType } from '../src/tools/getType.js'

describe('Katlux MCP Tools — Lookup & Registry', () => {
	describe('katlux_get_component', () => {
		it('returns exact API schema for KDatatable', () => {
			const res = handleGetComponent({ name: 'KDatatable' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('KDatatable')
			expect(data.category).toBe('data')
			expect(data.props.length).toBeGreaterThan(0)
			expect(data.example).toContain('KDatatable')
		})

		it('auto-prepends K prefix when omitted (e.g. "button" -> "KButton")', () => {
			const res = handleGetComponent({ name: 'button' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('KButton')
		})

		it('returns helpful suggestions when component is not found', () => {
			const res = handleGetComponent({ name: 'NonExistentGrid' })
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('not found in Katlux UI toolkit')
		})

		it('returns exact API schema for KGantt including virtual scrolling props', () => {
			const res = handleGetComponent({ name: 'KGantt' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('KGantt')
			const propNames = data.props.map((p: { name: string }) => p.name)
			expect(propNames).toContain('virtualScroll')
			expect(propNames).toContain('itemHeight')
			expect(propNames).toContain('viewportHeight')
			expect(propNames).toContain('buffer')
		})

		it('filters props, slots, and events when filter argument is provided for token savings', () => {
			const res = handleGetComponent({ name: 'KDatatable', filter: 'select' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.component).toBe('KDatatable')
			expect(data.filter).toBe('select')
			expect(data.matchedCount).toBeGreaterThan(0)
			expect(Array.isArray(data.props)).toBe(true)
			expect(data.props.length).toBeLessThan(15)
			const names = data.props.map((p: { name: string }) => p.name)
			expect(names.some((n: string) => n.toLowerCase().includes('select'))).toBe(true)
		})
	})

	describe('katlux_lookup_prop', () => {
		it('returns exact prop definition for KDatatable.selectAllScope', () => {
			const res = handleLookupProp({ component: 'KDatatable', prop: 'selectAllScope' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.component).toBe('KDatatable')
			expect(data.matchType).toBe('prop')
			expect(data.definition.name).toBe('selectAllScope')
			expect(data.definition.type).toContain('dataset')
		})

		it('auto-resolves component name without K prefix', () => {
			const res = handleLookupProp({ component: 'datatable', prop: 'virtualScroll' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.component).toBe('KDatatable')
			expect(data.matchType).toBe('prop')
			expect(data.definition.name).toBe('virtualScroll')
		})

		it('finds events when event name is queried', () => {
			const res = handleLookupProp({ component: 'KDatatable', prop: 'update:selectAllScope' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.component).toBe('KDatatable')
			expect(data.matchType).toBe('event')
			expect(data.definition.name).toBe('update:selectAllScope')
		})

		it('returns partial matches when exact name is not found', () => {
			const res = handleLookupProp({ component: 'KDatatable', prop: 'select' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.component).toBe('KDatatable')
			expect(data.partialMatches.props.length).toBeGreaterThan(0)
		})

		it('returns error with available prop suggestions when prop is totally unknown', () => {
			const res = handleLookupProp({ component: 'KDatatable', prop: 'nonExistentProp123' })
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('No prop, event, or slot matching "nonExistentProp123"')
		})
	})

	describe('katlux_list_components', () => {
		it('lists all components when no filter provided', () => {
			const res = handleListComponents({})
			const list = JSON.parse(res.content[0].text)
			expect(list.length).toBeGreaterThanOrEqual(30)
		})

		it('filters components by category', () => {
			const res = handleListComponents({ category: 'charts' })
			const list = JSON.parse(res.content[0].text)
			expect(list.every((c: { category: string; name: string }) => c.category === 'charts')).toBe(true)
			expect(list.some((c: { category: string; name: string }) => c.name === 'KLineChart')).toBe(true)
		})

		it('filters components by search query', () => {
			const res = handleListComponents({ query: 'picker' })
			const list = JSON.parse(res.content[0].text)
			expect(list.length).toBeGreaterThan(0)
			expect(list.some((c: { name: string }) => c.name.toLowerCase().includes('picker'))).toBe(true)
		})
	})

	describe('katlux_get_provider', () => {
		it('returns CFlatClientDataProvider details and recipe', () => {
			const res = handleGetProvider({ name: 'CFlatClientDataProvider' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('CFlatClientDataProvider')
			expect(data.type).toBe('client')
			expect(data.methods.some((m: { name: string }) => m.name === 'setDataChunked')).toBe(true)
			expect(data.recipe).toContain('new CFlatClientDataProvider')
		})

		it('returns CAPIFlatServerDataProvider details', () => {
			const res = handleGetProvider({ name: 'CAPIFlatServerDataProvider' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.type).toBe('server')
			expect(data.recipe).toContain('new CAPIFlatServerDataProvider')
		})

		it('returns ADataProvider details with unpaged mode pageSize documentation', () => {
			const res = handleGetProvider({ name: 'ADataProvider' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('ADataProvider')
			expect(data.type).toBe('base')
			const pageSizeOpt = data.constructorOptions.find((opt: { name: string }) => opt.name === 'pageSize')
			expect(pageSizeOpt).toBeDefined()
			expect(pageSizeOpt.description).toContain('unpaged mode')
		})
	})

	describe('katlux_list_icons', () => {
		it('lists all 50 SVG icons', () => {
			const res = handleListIcons({})
			const data = JSON.parse(res.content[0].text)
			expect(data.total).toBe(50)
			expect(data.icons).toContain('arrow-up')
			expect(data.icons).toContain('check')
			expect(data.icons).toContain('trash')
			expect(data.icons).toContain('katlux')
			expect(data.icons).toContain('katlux-logo')
		})

		it('fuzzy searches icons by query', () => {
			const res = handleListIcons({ query: 'arrow' })
			const data = JSON.parse(res.content[0].text)
			expect(data.matchedCount).toBe(4)
			expect(data.icons).toEqual(
				expect.arrayContaining(['arrow-down', 'arrow-left', 'arrow-right', 'arrow-up'])
			)
		})
	})

	describe('katlux_get_tokens', () => {
		it('returns all token categories when no category passed', () => {
			const res = handleGetTokens({})
			const categories = JSON.parse(res.content[0].text)
			expect(categories.length).toBeGreaterThanOrEqual(5)
		})

		it('returns color tokens with --primary scale', () => {
			const res = handleGetTokens({ category: 'color' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.category).toBe('color')
			expect(data.tokens.some((t: { name: string }) => t.name === '--primary-500')).toBe(true)
		})
	})

	describe('katlux_get_encryption', () => {
		it('returns overview catalog with available providers, integrations, and instructions when called with no args', () => {
			const res = handleGetEncryption({})
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.title).toContain('Cryptographic')
			expect(data.availableProviders.length).toBeGreaterThanOrEqual(6)
			expect(data.availableIntegrations.length).toBeGreaterThanOrEqual(3)
			expect(data.availableInstructions.length).toBeGreaterThanOrEqual(3)
			expect(data.envelopeContract).toBeDefined()
		})

		it('returns CWebCryptoEncryptionProvider details and recipe with symmetric alias', () => {
			const res = handleGetEncryption({ topic: 'symmetric' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.provider).toBe('CWebCryptoEncryptionProvider')
			expect(data.algorithm).toBe('AES-GCM-256')
			expect(data.methods.some((m: { name: string }) => m.name === 'encrypt')).toBe(true)
			expect(data.recipe).toContain('new CWebCryptoEncryptionProvider')
		})

		it('returns CECDHEncryptionProvider for hybrid tenant key wrapping', () => {
			const res = handleGetEncryption({ topic: 'ecdh' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.provider).toBe('CECDHEncryptionProvider')
			expect(data.algorithm).toContain('ECDH')
			expect(data.recipe).toContain('CECDHEncryptionProvider')
		})

		it('returns CKeyManager for role key wrapping and PEM imports', () => {
			const res = handleGetEncryption({ topic: 'keymanager' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.provider).toBe('CKeyManager')
			expect(data.methods.some((m: { name: string }) => m.name === 'wrapAccountKeyForUser')).toBe(true)
		})

		it('returns examples only when section: examples is specified to save tokens', () => {
			const res = handleGetEncryption({ topic: 'dataprovider', section: 'examples' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.integration).toBe('dataprovider')
			expect(data.example).toContain('CFlatClientDataProvider')
			expect(data.description).toBeUndefined()
		})

		it('returns instructions only when section: instructions is specified', () => {
			const res = handleGetEncryption({ topic: 'threatModel', section: 'instructions' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.title).toContain('Threat Model')
			expect(data.points.some((p: string) => p.includes('GDPR'))).toBe(true)
		})

		it('fuzzy searches across encryption data with query parameter', () => {
			const res = handleGetEncryption({ query: 'aad' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.results.length).toBeGreaterThan(0)
			expect(data.results.some((r: { type: string; name: string }) => r.type === 'instruction' && r.name === 'securityGuarantees')).toBe(true)
		})

		it('returns persistence search architecture when topic: persistenceSearch is requested', () => {
			const res = handleGetEncryption({ topic: 'persistenceSearch' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.title).toContain('Persistence')
			expect(data.points.some((p: string) => p.includes('B-Tree'))).toBe(true)
		})

		it('resolves persistenceSearch via datatable and persistence aliases', () => {
			const res1 = handleGetEncryption({ topic: 'persistence' })
			expect(res1.isError).toBeUndefined()
			const data1 = JSON.parse(res1.content[0].text)
			expect(data1.title).toContain('Persistence')

			const res2 = handleGetEncryption({ topic: 'datatable' })
			expect(res2.isError).toBeUndefined()
			const data2 = JSON.parse(res2.content[0].text)
			expect(data2.title).toContain('Persistence')
		})
	})

	describe('katlux_get_type', () => {
		it('returns exact type definition and import statement for IDataFilter', () => {
			const res = handleGetType({ name: 'IDataFilter' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('IDataFilter')
			expect(data.package).toBe('@katlux/providers')
			expect(data.kind).toBe('interface')
			expect(data.importStatement).toBe("import type { IDataFilter } from '@katlux/providers'")
			expect(data.definition).toContain('operator: EDataFilterOperator')
			expect(data.definition).toContain('field: TDataRow | IDataFilter | IDataFilter[]')
			expect(res.content[0].text.length).toBeLessThan(600)
		})

		it('performs case-insensitive lookup for type names', () => {
			const res = handleGetType({ name: 'itreenode' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('ITreeNode')
			expect(data.definition).toContain('hasChildren: boolean')
		})

		it('returns disambiguation candidate list for ambiguous queries', () => {
			const res = handleGetType({ name: 'Filter' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.matches).toBeDefined()
			expect(data.matches.length).toBeGreaterThan(1)
			expect(data.hint).toContain("Re-call katlux_get_type with the exact 'name'")
		})

		it('filters types by category', () => {
			const res = handleGetType({ name: 'IEncryptedPayload', category: 'encryption' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.category).toBe('encryption')
			expect(data.definition).toContain('__encrypted: true')
		})

		it('supports batch array lookups in katlux_get_type', () => {
			const res = handleGetType({
				name: ['IDataFilter', 'ECacheStrategy', 'NonExistentXYZ']
			})
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.count).toBe(2)
			expect(data.results.some((r: { name: string }) => r.name === 'IDataFilter')).toBe(true)
			expect(data.results.some((r: { name: string }) => r.name === 'ECacheStrategy')).toBe(true)
			expect(data.notFound).toContain('NonExistentXYZ')
		})

		it('returns disambiguation summary for ambiguous items inside batch array', () => {
			const res = handleGetType({
				name: ['Filter', 'ITreeNode']
			})
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.results.some((r: { name: string }) => r.name === 'ITreeNode')).toBe(true)
			expect(data.ambiguous).toBeDefined()
			expect(data.ambiguous[0].query).toBe('Filter')
			expect(data.ambiguous[0].matches.length).toBeGreaterThan(1)
		})

		it('warns against blind-indexing structured/bounded identifiers across encryption, provider, and type manifests', () => {
			const surfaces = [
				handleGetEncryption({ topic: 'controlledLeakage' }).content[0].text,
				handleGetEncryption({ topic: 'searchIndex' }).content[0].text,
				handleGetProvider({ name: 'EncryptionProvider' }).content[0].text,
				handleGetProvider({ name: 'CSearchIndex' }).content[0].text,
				handleGetType({ name: 'IBlindIndexOptions' }).content[0].text
			]

			for (const text of surfaces) {
				expect(text).toContain('national IDs')
				expect(text).toContain('document numbers')
				expect(text).toContain('phone numbers')
				expect(text).not.toMatch(/high-entropy[^.]*(national ID|document number|SSN|tax ID|phone)/i)
			}
		})
	})
})
