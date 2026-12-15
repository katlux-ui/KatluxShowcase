import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, h } from 'vue'
import { CFlatServerDataProvider } from '@katlux/providers'
import KDataIteratorDefault from '#toolkit/presets/default/components/KDataIterator/KDataIterator.vue'

describe('KDataIterator', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	const stubs = {
		KLoader: { template: '<div class="k-loader" />' },
		KGrid: { template: '<div class="k-grid"><slot /></div>' },
		KButton: { template: '<button type="button" class="k-btn" @click="$emit(\'click\', $event)"><slot /></button>' },
		KIcon: { template: '<i class="k-icon" />' },
		KBulkActions: { template: '<div class="k-bulk-actions" />' },
		KPagination: { template: '<div class="k-pagination" />' }
	}

	it('renders explicit error state for failed virtual window items instead of blank row slots and recovers on Retry', async () => {
		let failPage3 = true
		const dp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })

		await dp.setPageDataHandler(async (page, size) => {
			if (page === 3 && failPage3) {
				throw new Error('Iterator page 3 failed')
			}
			const start = (page - 1) * size
			return {
				rowCount: 60,
				rows: Array.from({ length: size }, (_, i) => ({
					id: start + i + 1,
					name: `Card ${start + i + 1}`
				}))
			}
		})

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const wrapper = mount(KDataIteratorDefault, {
			props: {
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 60,
				gap: 10,
				viewportHeight: 420,
				buffer: 0
			},
			slots: {
				row: (slotProps: { row: { name?: string } }) => h('div', { class: 'iterator-card' }, slotProps.row.name)
			},
			global: { stubs }
		})

		await nextTick()
		await new Promise(r => setTimeout(r, 30))
		await nextTick()
		expect(wrapper.text()).toContain('Card 1')

		// Pitch is 70px -> index 20 starts at scrollTop = 1400
		const container = wrapper.find('.k-data-iterator-virtual-container')
		container.element.scrollTop = 1400
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()

		const errorItems = wrapper.findAll('.k-data-iterator-item.is-error')
		expect(errorItems.length).toBeGreaterThan(0)
		expect(errorItems[0].find('.k-virtual-error-state[role="alert"]').exists()).toBe(true)
		expect(wrapper.text()).toContain('Iterator page 3 failed')
		expect(wrapper.find('.no-record').exists()).toBe(false)
		// Error item does not invoke normal row slot with blank content
		expect(errorItems[0].find('.iterator-card').exists()).toBe(false)

		failPage3 = false
		await errorItems[0].find('button').trigger('click')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()

		expect(wrapper.findAll('.k-data-iterator-item.is-error').length).toBe(0)
		expect(wrapper.text()).toContain('Card 21')
		warnSpy.mockRestore()
	})

	it('recovers when scrolling away and back and distinguishes initial failure from genuine empty records', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		let failPage3 = true
		const pagedDp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })
		await pagedDp.setPageDataHandler(async (page, size) => {
			if (page === 3 && failPage3) {
				throw new Error('Iterator transient error')
			}
			const start = (page - 1) * size
			return {
				rowCount: 60,
				rows: Array.from({ length: size }, (_, i) => ({
					id: start + i + 1,
					name: `Card ${start + i + 1}`
				}))
			}
		})

		const scrollWrapper = mount(KDataIteratorDefault, {
			props: {
				dataProvider: pagedDp,
				virtualScroll: true,
				itemHeight: 60,
				gap: 10,
				viewportHeight: 420,
				buffer: 0
			},
			slots: {
				row: (slotProps: { row: { name?: string } }) => h('div', { class: 'iterator-card' }, slotProps.row.name)
			},
			global: { stubs }
		})

		await nextTick()
		await new Promise(r => setTimeout(r, 30))

		const container = scrollWrapper.find('.k-data-iterator-virtual-container')
		container.element.scrollTop = 1400
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()
		expect(scrollWrapper.findAll('.k-data-iterator-item.is-error').length).toBeGreaterThan(0)

		// Scroll away after recovery, then back to page 3
		failPage3 = false
		container.element.scrollTop = 2800
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()
		expect(scrollWrapper.text()).toContain('Card 41')

		container.element.scrollTop = 1400
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()
		expect(scrollWrapper.findAll('.k-data-iterator-item.is-error').length).toBe(0)
		expect(scrollWrapper.text()).toContain('Card 21')
		scrollWrapper.unmount()

		let mode: 'fail' | 'empty' = 'fail'
		const dp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })

		await dp.setPageDataHandler(async () => {
			if (mode === 'fail') {
				throw new Error('Iterator outage')
			}
			return { rowCount: 0, rows: [] }
		})

		const wrapper = mount(KDataIteratorDefault, {
			props: {
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 60,
				gap: 10,
				viewportHeight: 420
			},
			slots: {
				row: (slotProps: { row: { name?: string } }) => h('div', { class: 'iterator-card' }, slotProps.row.name),
				error: (slotProps: { error: unknown; retry: () => void }) =>
					h('div', { class: 'custom-iterator-error' }, [
						h('span', String((slotProps.error as Error)?.message ?? slotProps.error)),
						h('button', { class: 'custom-retry', onClick: slotProps.retry }, 'Reload')
					])
			},
			global: { stubs }
		})

		await nextTick()
		await new Promise(r => setTimeout(r, 30))
		await nextTick()

		expect(wrapper.find('.k-data-iterator-error[role="alert"]').exists()).toBe(true)
		expect(wrapper.find('.custom-iterator-error').text()).toContain('Iterator outage')
		expect(wrapper.find('.no-record').exists()).toBe(false)

		mode = 'empty'
		await wrapper.find('.custom-retry').trigger('click')
		await nextTick()
		await new Promise(r => setTimeout(r, 30))
		await nextTick()

		expect(wrapper.find('.k-data-iterator-error').exists()).toBe(false)
		expect(wrapper.find('.no-record').exists()).toBe(true)
		warnSpy.mockRestore()
	})
})
