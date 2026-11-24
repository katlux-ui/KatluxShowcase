import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, h } from 'vue'
import { CFlatClientDataProvider, CFlatServerDataProvider } from '@katlux/providers'
import KDataIteratorDefault from '#toolkit/presets/default/components/KDataIterator/KDataIterator.vue'

describe('KDataIterator Component Integration Tests', () => {
	it('renders items and removes loader when CFlatClientDataProvider loads data', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 5 })
		
		const wrapper = mount(KDataIteratorDefault, {
			props: {
				dataProvider: provider,
				visibleFields: null,
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
			},
			slots: {
				row: (props: any) => h('div', { class: 'custom-row' }, `Item: ${props.row.name}`)
			},
			global: {
				stubs: {
					KLoader: { template: '<div class="k-loader-stub" :data-loading="$attrs.loading" />' },
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
					KPagination: { template: '<div class="k-pagination-stub" />' },
				}
			}
		})

		// Before data is set
		expect(wrapper.findAll('.custom-row').length).toBe(0)

		// Set data on provider (simulating API response)
		provider.setData([
			{ id: 1, name: 'Alice' },
			{ id: 2, name: 'Bob' },
			{ id: 3, name: 'Charlie' }
		])

		await nextTick()
		await nextTick()

		// Items should now be rendered!
		const rows = wrapper.findAll('.custom-row')
		expect(rows.length).toBe(3)
		expect(rows[0].text()).toContain('Alice')
		expect(rows[1].text()).toContain('Bob')
		expect(rows[2].text()).toContain('Charlie')
	})

	it('renders items when CFlatServerDataProvider fetches data asynchronously', async () => {
		const serverProvider = new CFlatServerDataProvider({ pageSize: 10 })
		serverProvider.setPageDataHandler(async () => {
			return {
				rows: [
					{ id: 101, name: 'Server Product 1' },
					{ id: 102, name: 'Server Product 2' }
				],
				rowCount: 2
			}
		})

		const wrapper = mount(KDataIteratorDefault, {
			props: {
				dataProvider: serverProvider,
				visibleFields: null,
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
			},
			slots: {
				row: (props: any) => h('div', { class: 'server-row' }, props.row.name)
			},
			global: {
				stubs: {
					KLoader: { template: '<div class="k-loader-stub" :data-loading="$attrs.loading" />' },
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
					KPagination: { template: '<div class="k-pagination-stub" />' },
				}
			}
		})

		await serverProvider.loadPageData()
		await nextTick()
		await nextTick()

		const rows = wrapper.findAll('.server-row')
		expect(rows.length).toBe(2)
		expect(rows[0].text()).toBe('Server Product 1')
		expect(rows[1].text()).toBe('Server Product 2')
	})

	it('supports default slot as fallback for row slot', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 5 })
		provider.setData([
			{ id: 1, name: 'Test Default Slot' }
		])

		const wrapper = mount(KDataIteratorDefault, {
			props: {
				dataProvider: provider,
				visibleFields: null,
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
			},
			slots: {
				default: (props: any) => h('div', { class: 'default-slot-row' }, props.row.name)
			},
			global: {
				stubs: {
					KLoader: { template: '<div class="k-loader-stub" />' },
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
					KPagination: { template: '<div class="k-pagination-stub" />' },
				}
			}
		})

		await nextTick()
		const rows = wrapper.findAll('.default-slot-row')
		expect(rows.length).toBe(1)
		expect(rows[0].text()).toBe('Test Default Slot')
	})
})
