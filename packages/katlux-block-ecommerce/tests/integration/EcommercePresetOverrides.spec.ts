import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import * as appMock from '#app'
import { setKatluxBridge, resetStandaloneKatluxState } from '#toolkit/composables/useKatluxContext'
import {
	registerPresetComponents,
	clearPresetComponentCache
} from '#toolkit/composables/usePresetComponent'
import KProductList from '#block-ecommerce/components/KProductList/KProductList.global.vue'
import KProductListItem from '#block-ecommerce/components/KProductListItem/KProductListItem.global.vue'
import { ecommerce } from '../../src/vue'

function setActivePreset(preset: string | string[]) {
	vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
		katluxToolkit: {
			activePreset: preset
		}
	} as any)
}

function createProvider() {
	const provider = new CFlatClientDataProvider({ pageSize: 2, currentPage: 1 })
	provider.setData([
		{ id: 1, title: 'Keyboard', price: 99, currency: 'USD' },
		{ id: 2, title: 'Mouse', price: 49, currency: 'USD' }
	])
	return provider
}

describe('EcommerceBlockPresetOverrides', () => {
	enableAutoUnmount(afterEach)

	beforeEach(() => {
		clearPresetComponentCache()
		setKatluxBridge(null)
		resetStandaloneKatluxState()
		vi.restoreAllMocks()
		setKatluxBridge({
			useAppConfig: () => appMock.useAppConfig() as any,
			useState: ((key?: string, init?: () => any) => appMock.useState(key || '', init)) as any
		})
	})

	it('exports preset-overridable global wrappers from standalone vue descriptor', () => {
		const block = ecommerce()
		expect(block.name).toBe('block-ecommerce')
		expect(block.components?.KProductList).toBe(KProductList)
		expect(block.components?.KProductListItem).toBe(KProductListItem)
	})

	it('renders default KProductList and KProductListItem when activePreset is default or lacks overrides', () => {
		setActivePreset('default')
		const listWrapper = mount(KProductList, {
			props: { dataProvider: createProvider() },
			global: {
				stubs: {
					KPagination: { template: '<div class="k-pagination-stub" />' },
					KProductListItem
				}
			}
		})
		expect(listWrapper.find('.k-product-list').exists()).toBe(true)
		expect(listWrapper.findAll('.k-product-list-item')).toHaveLength(2)

		setActivePreset('preset-without-ecommerce')
		const itemWrapper = mount(KProductListItem, {
			props: { item: { id: 1, title: 'Monitor', price: 299 } }
		})
		expect(itemWrapper.find('.k-product-list-item').exists()).toBe(true)
		expect(itemWrapper.find('.item-title').text()).toBe('Monitor')
	})

	it('overrides KProductList via registerPresetComponents and forwards props, emits, and slots', async () => {
		const CustomProductList = defineComponent({
			name: 'CustomProductList',
			props: {
				layout: { type: String, default: 'grid' },
				gridColumns: { type: [Number, String], default: 4 }
			},
			emits: ['update:currentPage', 'update:pageSize'],
			setup(props, { emit, slots }) {
				return () => h('section', {
					class: 'custom-product-list',
					'data-layout': props.layout,
					'data-cols': String(props.gridColumns)
				}, [
					slots.default?.({ item: { id: 1, title: 'Custom Item' }, index: 0 }),
					slots.empty?.(),
					h('button', { class: 'emit-page', onClick: () => emit('update:currentPage', 3) }),
					h('button', { class: 'emit-size', onClick: () => emit('update:pageSize', 24) })
				])
			}
		})

		registerPresetComponents('custom-shop', {
			'./components/KProductList/KProductList.vue': CustomProductList
		})
		setActivePreset('custom-shop')

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: createProvider(),
				layout: 'list',
				gridColumns: 2
			},
			slots: {
				default: ({ item }: { item: { title: string } }) => h('span', { class: 'slot-item' }, item.title),
				empty: () => h('span', { class: 'slot-empty' }, 'No items')
			}
		})

		const root = wrapper.find('.custom-product-list')
		expect(root.exists()).toBe(true)
		expect(root.attributes('data-layout')).toBe('list')
		expect(root.attributes('data-cols')).toBe('2')
		expect(wrapper.find('.slot-item').text()).toBe('Custom Item')
		expect(wrapper.find('.slot-empty').text()).toBe('No items')

		await wrapper.find('.emit-page').trigger('click')
		await wrapper.find('.emit-size').trigger('click')
		expect(wrapper.emitted('update:currentPage')?.[0]).toEqual([3])
		expect(wrapper.emitted('update:pageSize')?.[0]).toEqual([24])
	})

	it('overrides KProductListItem synchronously and via async loader', async () => {
		const CustomItem = defineComponent({
			name: 'CustomProductListItem',
			props: {
				item: { type: Object, required: true }
			},
			setup(props) {
				return () => h('article', { class: 'custom-product-item' }, String(props.item.title))
			}
		})

		registerPresetComponents('custom-shop-item', {
			KProductListItem: CustomItem
		})
		setActivePreset('custom-shop-item')

		const syncWrapper = mount(KProductListItem, {
			props: { item: { id: 1, title: 'Webcam', price: 79 } }
		})
		expect(syncWrapper.find('.custom-product-item').text()).toBe('Webcam')

		clearPresetComponentCache()
		registerPresetComponents('async-shop-item', {
			KProductListItem: () => Promise.resolve(CustomItem)
		})
		setActivePreset('async-shop-item')

		const asyncWrapper = mount(KProductListItem, {
			props: { item: { id: 2, title: 'Mic', price: 129 } }
		})
		await flushPromises()
		expect(asyncWrapper.find('.custom-product-item').text()).toBe('Mic')
	})
})
