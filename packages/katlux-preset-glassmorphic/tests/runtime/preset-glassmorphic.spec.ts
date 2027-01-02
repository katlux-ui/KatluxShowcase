import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { h } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import GlassKProductList from '../../src/runtime/components/KProductList/KProductList.vue'

const registerPresetComponentsMock = vi.fn()
vi.mock('#toolkit/composables/usePresetComponent', () => ({
	registerPresetComponents: registerPresetComponentsMock
}))

describe('Katlux Preset Glassmorphic Suite (@katlux/preset-glassmorphic)', () => {
	it('registers glassmorphic preset with KTabs and KProductList overrides via runtime plugin', async () => {
		registerPresetComponentsMock.mockClear()
		const { default: glassPlugin } = await import('../../src/runtime/plugin')
		;(glassPlugin as () => void)()
		expect(registerPresetComponentsMock).toHaveBeenCalledWith(
			'glassmorphic',
			expect.objectContaining({
				'./components/KTabs/KTabs.vue': expect.any(Function),
				'./components/KProductList/KProductList.vue': expect.any(Function)
			})
		)
	})

	it('renders frosted glass KProductList cards, price pill, actions, and custom slots', async () => {
		const actionSpy = vi.fn()
		const provider = new CFlatClientDataProvider({ pageSize: 2, currentPage: 1 })
		provider.setData([
			{ id: 1, title: 'Prism Headphones', description: 'Crystal audio', price: 249, currency: 'USD' },
			{ id: 2, title: 'Aura Keyboard', description: 'Tactile switches', price: 159, currency: 'EUR' }
		])

		const wrapper = mount(GlassKProductList, {
			props: {
				dataProvider: provider,
				layout: 'grid',
				gridColumns: 2,
				rowActions: [{ label: 'Add', action: actionSpy }]
			},
			global: {
				stubs: {
					KPagination: { template: '<div class="k-pagination-stub" />' },
					KIcon: { template: '<span class="k-icon-stub" />' },
					KButton: { template: '<button type="button"><slot /></button>' }
				}
			}
		})

		expect(wrapper.find('.glass-product-list').exists()).toBe(true)
		expect(wrapper.find('.glass-product-list__layout-badge').text()).toBe('Grid')
		expect(wrapper.findAll('.glass-product-card')).toHaveLength(2)
		expect(wrapper.findAll('.glass-product-card__price-pill')[0].text()).toContain('249')

		await wrapper.find('.glass-product-card__actions button').trigger('click')
		expect(actionSpy).toHaveBeenCalledTimes(1)
		expect(actionSpy.mock.calls[0][0].title).toBe('Prism Headphones')

		const customSlotWrapper = mount(GlassKProductList, {
			props: { dataProvider: provider, layout: 'list' },
			slots: {
				default: ({ item }: { item: { title: string } }) => h('div', { class: 'custom-slot-card' }, item.title)
			},
			global: {
				stubs: {
					KPagination: { template: '<div class="k-pagination-stub" />' },
					KIcon: { template: '<span class="k-icon-stub" />' }
				}
			}
		})
		expect(customSlotWrapper.find('.glass-product-list').classes()).toContain('is-list')
		expect(customSlotWrapper.findAll('.custom-slot-card')).toHaveLength(2)
	})

	it('defines valid [data-preset~="glassmorphic"] selector in css-variables.scss', () => {
		const scssPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		expect(existsSync(scssPath)).toBe(true)

		const content = readFileSync(scssPath, 'utf8')
		expect(content).toContain('[data-preset~="glassmorphic"]')
	})

	it('defines translucent glass tokens without double-diluting panel opacity or global selector overrides', () => {
		const varsPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		const indexPath = resolve(__dirname, '../../src/runtime/assets/scss/index.scss')
		const varsContent = readFileSync(varsPath, 'utf8')
		const indexContent = readFileSync(indexPath, 'utf8')

		expect(varsContent).toContain('--panel-bg-default: #ffffff;')
		expect(varsContent).toContain('--panel-bg-opacity: 0.65;')
		expect(varsContent).toContain('--panel-blur: 16px;')
		expect(varsContent).toContain('--panel-backdrop-filter: blur(16px) saturate(180%);')
		expect(indexContent.trim()).toBe("@use './css-variables.scss';")
	})
})
