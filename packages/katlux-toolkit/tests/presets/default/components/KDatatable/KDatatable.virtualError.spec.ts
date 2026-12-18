import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, h } from 'vue'
import { CFlatServerDataProvider } from '@katlux/providers'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KDatatableModern from '#preset-modern/components/KDatatable/KDatatable.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'

describe('KDatatable', () => {
	const origUseAppConfig = (globalThis as any).useAppConfig

	afterEach(() => {
		;(globalThis as any).useAppConfig = origUseAppConfig
		clearPresetComponentCache()
		vi.restoreAllMocks()
	})

	const stubs = {
		KGrid: { template: '<div class="k-grid"><slot /></div>' },
		KLoader: { template: '<div class="k-loader" />' },
		KTooltip: { template: '<div><slot /></div>' },
		KButton: { template: '<button type="button" class="k-btn" @click="$emit(\'click\', $event)"><slot /></button>' },
		KIcon: { template: '<i class="k-icon" />' },
		KPagination: { template: '<div class="k-pagination" />' },
		KBulkActions: { template: '<div class="k-bulk-actions" />' },
		KCheckbox: { template: '<input type="checkbox" class="k-checkbox" />' }
	}

	const presets = [
		{ name: 'default', preset: 'default', scrollSelector: '.datatable-container' },
		{ name: 'modern', preset: 'modern', scrollSelector: '.k-datatable-wrapper' }
	] as const

	const setupPreset = (preset: 'default' | 'modern') => {
		if (preset === 'modern') {
			registerPresetComponents('modern', {
				'./components/KDatatable/KDatatable.vue': KDatatableModern
			})
		}
		;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: preset } })
	}

	it.each(presets)('surfaces virtual window fetch errors on $name preset and recovers on Retry click', async ({ preset, scrollSelector }) => {
		setupPreset(preset)
		let failPage3 = true
		const dp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })

		await dp.setPageDataHandler(async (page, size) => {
			if (page === 3 && failPage3) {
				throw new Error('Window fetch failed for page 3')
			}
			const start = (page - 1) * size
			return {
				rowCount: 60,
				rows: Array.from({ length: size }, (_, i) => ({
					id: start + i + 1,
					name: `Row ${start + i + 1}`
				}))
			}
		})

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const wrapper = mount(KDatatableGlobal as any, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				bulkActions: [{ label: 'Delete', action: vi.fn() }],
				rowActions: [{ label: 'Edit', action: vi.fn() }],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 0
			},
			global: { stubs }
		})

		await nextTick()
		await new Promise(r => setTimeout(r, 30))
		await nextTick()

		expect(wrapper.text()).toContain('Row 1')

		const container = wrapper.find(scrollSelector)
		container.element.scrollTop = 800
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()

		const errorRows = wrapper.findAll('tr.k-error-row')
		expect(errorRows.length).toBeGreaterThan(0)
		expect(wrapper.find('td.error-state[role="alert"]').exists()).toBe(true)
		expect(wrapper.text()).toContain('Window fetch failed for page 3')
		expect(wrapper.text()).not.toContain('no result')
		// Error placeholder rows must not render row checkboxes or row action buttons
		expect(errorRows[0].find('.k-checkbox').exists()).toBe(false)
		expect(errorRows[0].text()).not.toContain('Edit')

		failPage3 = false
		await errorRows[0].find('td.error-state button').trigger('click')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()

		expect(wrapper.findAll('tr.k-error-row').length).toBe(0)
		expect(wrapper.text()).toContain('Row 21')
		warnSpy.mockRestore()
	})

	it.each(presets)('recovers on $name preset when scrolling away from failed page and back', async ({ preset, scrollSelector }) => {
		setupPreset(preset)
		let failPage3 = true
		const dp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })

		await dp.setPageDataHandler(async (page, size) => {
			if (page === 3 && failPage3) {
				throw new Error('Temporary window error')
			}
			const start = (page - 1) * size
			return {
				rowCount: 60,
				rows: Array.from({ length: size }, (_, i) => ({
					id: start + i + 1,
					name: `Row ${start + i + 1}`
				}))
			}
		})

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const wrapper = mount(KDatatableGlobal as any, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 0
			},
			global: { stubs }
		})

		await nextTick()
		await new Promise(r => setTimeout(r, 30))

		const container = wrapper.find(scrollSelector)
		container.element.scrollTop = 800
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()
		expect(wrapper.findAll('tr.k-error-row').length).toBeGreaterThan(0)

		failPage3 = false
		container.element.scrollTop = 1600
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()
		expect(wrapper.text()).toContain('Row 41')

		container.element.scrollTop = 800
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()

		expect(wrapper.findAll('tr.k-error-row').length).toBe(0)
		expect(wrapper.text()).toContain('Row 21')
		warnSpy.mockRestore()
	})

	it.each(presets)('distinguishes failed initial load from genuine empty records on $name preset and supports custom #error slot', async ({ preset }) => {
		setupPreset(preset)
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		let mode: 'fail' | 'empty' = 'fail'
		const dp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })

		await dp.setPageDataHandler(async () => {
			if (mode === 'fail') {
				throw new Error('Initial server outage')
			}
			return { rowCount: 0, rows: [] }
		})

		const wrapper = mount(KDatatableGlobal as any, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400
			},
			slots: {
				error: (slotProps: { error: unknown; retry: () => void }) =>
					h('div', { class: 'custom-datatable-error' }, [
						h('span', String((slotProps.error as Error)?.message ?? slotProps.error)),
						h('button', { class: 'custom-retry-btn', onClick: slotProps.retry }, 'Try Again')
					])
			},
			global: { stubs }
		})

		await nextTick()
		await new Promise(r => setTimeout(r, 30))
		await nextTick()

		expect(wrapper.find('tr.error-row').exists()).toBe(true)
		expect(wrapper.find('tr.empty-row').exists()).toBe(false)
		expect(wrapper.find('.custom-datatable-error').text()).toContain('Initial server outage')

		// Dual negative case: once provider returns empty dataset cleanly, show empty state instead of error
		mode = 'empty'
		await wrapper.find('.custom-retry-btn').trigger('click')
		await nextTick()
		await new Promise(r => setTimeout(r, 30))
		await nextTick()

		expect(wrapper.find('tr.error-row').exists()).toBe(false)
		expect(wrapper.find('tr.empty-row').exists()).toBe(true)
		warnSpy.mockRestore()
	})
})
