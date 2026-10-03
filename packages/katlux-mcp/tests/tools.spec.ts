import { describe, it, expect } from 'vitest'
import { handleGetComponent } from '../src/tools/getComponent.js'
import { handleListComponents } from '../src/tools/listComponents.js'
import { handleGetProvider } from '../src/tools/getProvider.js'
import { handleListIcons } from '../src/tools/listIcons.js'
import { handleGetTokens } from '../src/tools/getTokens.js'
import { handleScaffold } from '../src/tools/scaffold.js'
import { handleCreatePreset } from '../src/tools/createPreset.js'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

describe('Katlux MCP Tools', () => {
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
			const propNames = data.props.map((p: any) => p.name)
			expect(propNames).toContain('virtualScroll')
			expect(propNames).toContain('itemHeight')
			expect(propNames).toContain('viewportHeight')
			expect(propNames).toContain('buffer')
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
			expect(list.every((c: any) => c.category === 'charts')).toBe(true)
			expect(list.some((c: any) => c.name === 'KLineChart')).toBe(true)
		})

		it('filters components by search query', () => {
			const res = handleListComponents({ query: 'picker' })
			const list = JSON.parse(res.content[0].text)
			expect(list.length).toBeGreaterThan(0)
			expect(list.some((c: any) => c.name.toLowerCase().includes('picker'))).toBe(true)
		})
	})

	describe('katlux_get_provider', () => {
		it('returns CFlatClientDataProvider details and recipe', () => {
			const res = handleGetProvider({ name: 'CFlatClientDataProvider' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('CFlatClientDataProvider')
			expect(data.type).toBe('client')
			expect(data.methods.some((m: any) => m.name === 'setDataChunked')).toBe(true)
			expect(data.recipe).toContain('new CFlatClientDataProvider')
		})

		it('returns CAPIFlatServerDataProvider details', () => {
			const res = handleGetProvider({ name: 'CAPIFlatServerDataProvider' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.type).toBe('server')
			expect(data.recipe).toContain('new CAPIFlatServerDataProvider')
		})
	})

	describe('katlux_list_icons', () => {
		it('lists all 48 SVG icons', () => {
			const res = handleListIcons({})
			const data = JSON.parse(res.content[0].text)
			expect(data.total).toBe(48)
			expect(data.icons).toContain('arrow-up')
			expect(data.icons).toContain('check')
			expect(data.icons).toContain('trash')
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
			expect(data.tokens.some((t: any) => t.name === '--primary-500')).toBe(true)
		})
	})

	describe('katlux_scaffold', () => {
		it('scaffolds datatable page with CAPIFlatServerDataProvider', () => {
			const res = handleScaffold({
				template: 'datatable-page',
				entityName: 'Product',
				useServerProvider: true
			})
			const code = res.content[0].text
			expect(code).toContain('CAPIFlatServerDataProvider')
			expect(code).toContain('KDatatable(')
			expect(code).toContain(':dataProvider="dataProvider"')
			expect(code).toContain(':visibleFields="visibleFields"')
			expect(code).toContain('url: \'/api/products\'')
		})

		it('scaffolds chart dashboard with pageSize: -1', () => {
			const res = handleScaffold({
				template: 'chart-dashboard',
				entityName: 'Revenue'
			})
			const code = res.content[0].text
			expect(code).toContain('KLineChart')
			expect(code).toContain('pageSize: -1')
		})

		it('scaffolds form with validation', () => {
			const res = handleScaffold({
				template: 'form-with-validation',
				entityName: 'Customer'
			})
			const code = res.content[0].text
			expect(code).toContain('KTextbox(')
			expect(code).toContain('isSubmitting')
		})
	})

	describe('katlux_create_preset', () => {
		it('scaffolds a preset with base preset cascade snippet via MCP tool', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-mcp-preset-'))
			try {
				const res = handleCreatePreset({
					name: 'test-cyber',
					base: 'modern',
					cwd: testDir
				})
				expect(res.isError).toBeUndefined()
				const payload = JSON.parse(res.content[0].text)
				expect(payload.presetName).toBe('test-cyber')
				expect(payload.basePreset).toBe('modern')
				expect(payload.configSnippet).toContain("activePreset: ['test-cyber', 'modern']")
			} finally {
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('returns error result for invalid preset names', () => {
			const res = handleCreatePreset({
				name: 'Invalid Name'
			})
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Failed to scaffold preset')
		})
	})
})
