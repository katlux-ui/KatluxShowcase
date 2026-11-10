import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import KDatatableDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue'
import KDatatableGlobal from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.global.vue'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'
import { CAPIFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider'
import { CFlatServerDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatServerDataProvider'
import { CAPIFlatServerDataProvider } from '../../packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider'
import { EDataFilterOperator } from '../../packages/katlux-providers/services/types'

describe('KDatatable Virtual Scrolling & Sticky Headers Unit Tests (TASK-002)', () => {
	const originalFetch = (globalThis as any).$fetch

	afterEach(() => {
		(globalThis as any).$fetch = originalFetch
	})

	const generateData = (count: number) => {
		return Array.from({ length: count }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`,
			email: `user${i + 1}@example.com`,
			role: i % 2 === 0 ? 'Admin' : 'Member'
		}))
	}

	it('renders traditional paginated layout with KPagination when virtualScroll is false', () => {
		const items = generateData(50)
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email', 'role'],
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
				virtualScroll: false
			},
			global: {
				stubs: {
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KLoader: { template: '<div class="k-loader-stub" />' },
					KCheckbox: { template: '<input type="checkbox" />' },
					KTooltip: { template: '<div><slot /></div>' },
					KButton: { template: '<button><slot /></button>' },
					KIcon: { template: '<i />' },
					KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
					KPagination: { template: '<div class="k-pagination-stub" />' }
				}
			}
		})

		expect(wrapper.classes()).not.toContain('is-virtual-scroll')
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(true)

		// Page size is 10, so exactly 10 rows should be rendered
		const rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBe(10)
	})

	it('activates virtual windowing and renders top/bottom spacers when virtualScroll is true with 10,000 items', () => {
		const items = generateData(10000)
		const dp = new CFlatClientDataProvider({ pageSize: 10000 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email', 'role'],
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 5
			},
			global: {
				stubs: {
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KLoader: { template: '<div class="k-loader-stub" />' },
					KCheckbox: { template: '<input type="checkbox" />' },
					KTooltip: { template: '<div><slot /></div>' },
					KButton: { template: '<button><slot /></button>' },
					KIcon: { template: '<i />' },
					KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
					KPagination: { template: '<div class="k-pagination-stub" />' }
				}
			}
		})

		expect(wrapper.classes()).toContain('is-virtual-scroll')
		// Traditional pagination controls are hidden in virtual mode
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(false)

		// 10,000 items in dataset, but DOM should only mount ~21-25 rows!
		const dataRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(dataRows.length).toBeLessThan(35)
		expect(dataRows.length).toBeGreaterThan(15)

		// Top spacer is 0 at top, bottom spacer exists for the remaining ~9975 rows
		const topSpacer = wrapper.find('tr.k-virtual-spacer.is-top')
		expect(topSpacer.exists()).toBe(false) // 0 height, so v-if is false initially

		const bottomSpacer = wrapper.find('tr.k-virtual-spacer.is-bottom')
		expect(bottomSpacer.exists()).toBe(true)
	})

	it('activates virtual windowing with default provider pageSize (10) over 10,000 items', () => {
		const items = generateData(10000)
		// Default CFlatClientDataProvider has pageSize: 10, pageData.length is 10
		const dp = new CFlatClientDataProvider()
		dp.setData(items)
		expect(dp.pageData.length).toBe(10)
		expect(dp.allData.length).toBe(10000)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email', 'role'],
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 5
			},
			global: {
				stubs: {
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KLoader: { template: '<div class="k-loader-stub" />' },
					KCheckbox: { template: '<input type="checkbox" />' },
					KTooltip: { template: '<div><slot /></div>' },
					KButton: { template: '<button><slot /></button>' },
					KIcon: { template: '<i />' },
					KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
					KPagination: { template: '<div class="k-pagination-stub" />' }
				}
			}
		})

		expect(wrapper.classes()).toContain('is-virtual-scroll')
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(false)

		// 10,000 items in dataset, DOM should mount the virtual window (~20-25 rows)
		const dataRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(dataRows.length).toBeLessThan(35)
		expect(dataRows.length).toBeGreaterThan(15)

		// Bottom spacer must exist and be calculated from all 10,000 rows (not just the 10 pageData rows)
		const bottomSpacer = wrapper.find('tr.k-virtual-spacer.is-bottom')
		expect(bottomSpacer.exists()).toBe(true)
	})

	it('supports keyboard navigation via ArrowDown/ArrowUp in virtual mode', async () => {
		const items = generateData(100)
		const dp = new CFlatClientDataProvider({ pageSize: 100 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		const container = wrapper.find('.datatable-container')
		expect(container.exists()).toBe(true)

		await container.trigger('keydown', { key: 'ArrowDown' })
		const focusedRow = wrapper.find('tr.active-focus')
		expect(focusedRow.exists()).toBe(true)
	})

	it('dynamically reflects filtering and sorting in virtual mode using rowMap / rowCount', async () => {
		const items = [
			{ id: 1, name: 'Charlie', role: 'Member' },
			{ id: 2, name: 'Alice', role: 'Admin' },
			{ id: 3, name: 'Bob', role: 'Member' },
			{ id: 4, name: 'David', role: 'Admin' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 100 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'role'],
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400
			},
			global: {
				stubs: {
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()

		// Filter for role == 'Admin' (immediate = true to bypass debounce)
		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { role: 'Admin' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Only Alice and David should be rendered in virtual window
		let rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer)')
		expect(rows.length).toBe(2)
		expect(rows[0].text()).toContain('Alice')
		expect(rows[1].text()).toContain('David')

		// Sort by name descending -> David, Alice (immediate = true)
		dp.setSortList([{ field: 'name', direction: 'desc' }], true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer)')
		expect(rows.length).toBe(2)
		expect(rows[0].text()).toContain('David')
		expect(rows[1].text()).toContain('Alice')
	})

	it('selects all virtual rows when selectAll is toggled in virtual mode', async () => {
		const items = Array.from({ length: 50 }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`
		}))
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const selectedRows = ref<any[]>([])
		const selectAll = ref(false)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				virtualScroll: true,
				selectedRows: selectedRows.value,
				selectAll: selectAll.value,
				'onUpdate:selectedRows': (val: any[]) => { selectedRows.value = val },
				'onUpdate:selectAll': (val: boolean) => { selectAll.value = val }
			},
			global: {
				stubs: {
					KGrid: true,
					KLoader: true,
					KCheckbox: true,
					KBulkActions: true,
					KPagination: true
				}
			}
		})

		await wrapper.vm.$nextTick()

		// Toggle selectAll to true
		await wrapper.setProps({ selectAll: true })
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// In dataset mode (virtualScroll), selectAll is a fast boolean flag without row duplication
		expect(selectAll.value).toBe(true)
		expect(selectedRows.value.length).toBe(0)
	})

	it('renders decrypted plaintext in virtual mode when provider uses encryption without datatable needing encryption logic', async () => {
		const rawTasks = [
			{ id: 1, title: 'Task Alpha', description: 'Top Secret Payload 1' },
			{ id: 2, title: 'Task Beta', description: 'Top Secret Payload 2' },
			{ id: 3, title: 'Task Gamma', description: 'Top Secret Payload 3' }
		]

		const dp = new CFlatClientDataProvider({
			pageSize: 0,
			encryption: {
				enabled: true,
				key: 'virtual-scroll-secret-key-32-len!',
				fields: ['description']
			}
		})

		await dp.setData(rawTasks)

		// Provider's internal storage has ciphertext
		expect((dp.allData[0] as any).description.__encrypted).toBe(true)

		// Provider's pageData has plaintext decrypted by the encryption provider
		expect((dp.pageData[0] as any).description).toBe('Top Secret Payload 1')

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'title', 'description'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Datatable renders plaintext rows directly from pageRows without needing encryption awareness
		const rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer)')
		expect(rows.length).toBe(3)
		expect(rows[0].text()).toContain('Top Secret Payload 1')
		expect(rows[1].text()).toContain('Top Secret Payload 2')
		expect(rows[2].text()).toContain('Top Secret Payload 3')
		// Ensure no __encrypted ciphertext object is displayed
		expect(rows[0].text()).not.toContain('__encrypted')
	})

	it('maintains virtual scrolling across the full dataset with decrypted rows from data provider without datatable knowing about encryption', async () => {
		const rawTasks = Array.from({ length: 60 }, (_, i) => ({
			id: i + 1,
			title: `Task #${i + 1}`,
			secretData: `Secret Info ${i + 1}`
		}))

		const dp = new CFlatClientDataProvider({
			pageSize: 0, // Unpaged mode: full dataset decrypted for virtual scrolling
			encryption: {
				enabled: true,
				key: 'virtual-scroll-secret-key-32-len!',
				fields: ['secretData']
			}
		})

		await dp.setData(rawTasks)

		// Provider's pageData has all 60 items in unpaged mode
		expect(dp.pageData.length).toBe(60)
		// Provider's allData has all 60 items encrypted
		expect(dp.allData.length).toBe(60)
		expect((dp.allData[25] as any).secretData.__encrypted).toBe(true)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'title', 'secretData'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// 1. Virtual scrolling DOES NOT disappear: bottom spacer exists representing remaining ~45 rows!
		const bottomSpacer = wrapper.find('tr.k-virtual-spacer.is-bottom')
		expect(bottomSpacer.exists()).toBe(true)

		// 2. Window size is constrained to visible rows (~12-15), NOT all 60, and NOT locked to just 10
		const visibleRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(visibleRows.length).toBeGreaterThanOrEqual(10)
		expect(visibleRows.length).toBeLessThan(25)

		// 3. Visible rows are decrypted plaintext, NOT ciphertext objects
		expect(visibleRows[0].text()).toContain('Secret Info 1')
		expect(visibleRows[0].text()).not.toContain('__encrypted')
	})

	it('dynamically decrypts new pages on virtual scroll with pageSize > 0 and keeps previous pages decrypted', async () => {
		const rawTasks = Array.from({ length: 60 }, (_, i) => ({
			id: i + 1,
			title: `Task #${i + 1}`,
			secretData: `Secret Info ${i + 1}`
		}))

		const dp = new CFlatClientDataProvider({
			pageSize: 10,
			encryption: {
				enabled: true,
				key: 'virtual-scroll-secret-key-32-len!',
				fields: ['secretData']
			}
		})

		await dp.setData(rawTasks)

		// Page 1 is initially decrypted (10 items)
		expect(dp.pageData.length).toBe(10)
		expect(dp.pageData[0].secretData).toBe('Secret Info 1')

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'title', 'secretData'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Initial visible rows are decrypted
		const initialRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(initialRows[0].text()).toContain('Secret Info 1')
		expect(initialRows[0].text()).not.toContain('__encrypted')

		// Simulate scroll down to row 10 (Page 2)
		const container = wrapper.find('.datatable-container')
		expect(container.exists()).toBe(true)
		container.element.scrollTop = 400 // row 10
		await container.trigger('scroll')

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 100))
		await wrapper.vm.$nextTick()

		// Verify new page rows are decrypted!
		const scrolledRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const rowsText = scrolledRows.map(r => r.text()).join(' ')
		expect(rowsText).toContain('Secret Info 11')
		expect(rowsText).not.toContain('__encrypted')

		// Memory at rest beyond loaded pages remains encrypted
		expect((dp.allData[55] as any).secretData.__encrypted).toBe(true)
	})

	it('mounts KDatatable with CAPIFlatClientDataProvider, fetches once and renders virtual scrolling purely client-side (BUG-021)', async () => {
		const allUsers = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`,
			email: `user${i + 1}@example.com`
		}))

		const mockFetch = vi.fn().mockResolvedValue({ rows: allUsers, rowCount: 30 })
			; (globalThis as any).$fetch = mockFetch

		const dp = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10
		})

		await dp.setAPIUrl('/api/users')

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(dp.rowCount).toBe(30)
		expect(dp.allData.length).toBe(30)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Initial window renders ~12-15 rows (viewport 10 + buffer 2)
		let renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows.length).toBeLessThanOrEqual(16)
		expect(renderedRows[0].text()).toContain('User 1')

		// Scroll down to row 10 (scrollTop = 400)
		const container = wrapper.find('.datatable-container')
		expect(container.exists()).toBe(true)

		container.element.scrollTop = 400
		await container.trigger('scroll')

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Verify new virtual window includes subsequent rows without extra HTTP requests
		expect(mockFetch).toHaveBeenCalledTimes(1) // Still exactly 1 request
		renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const allText = renderedRows.map(r => r.text()).join(' ')
		expect(allText).toContain('User 11')
	})

	it('preserves undefined itemHeight default in KDatatableGlobal to allow preset-specific defaults (BUG-038)', async () => {
		const items = generateData(20)
		const dp = new CFlatClientDataProvider({ pageSize: 20 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				virtualScroll: true
				// itemHeight omitted
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()
		expect(wrapper.props().itemHeight).toBeUndefined()
	})

	it('clears stale delivered rows cache and initiates decryption for active viewport upon sorting encrypted virtual table (BUG-039)', async () => {
		const rawTasks = Array.from({ length: 60 }, (_, i) => ({
			id: i + 1,
			title: `Task #${i + 1}`,
			secretData: `Secret Info ${i + 1}`
		}))

		const dp = new CFlatClientDataProvider({
			pageSize: 10,
			encryption: {
				enabled: true,
				key: 'virtual-scroll-secret-key-32-len!',
				fields: ['secretData']
			}
		})

		await dp.setData(rawTasks)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp as any,
				visibleFields: ['id', 'title', 'secretData'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Initial visible rows are decrypted and show Task #1
		let visibleRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(visibleRows[0].text()).toContain('Task #1')
		expect(visibleRows[0].text()).toContain('Secret Info 1')
		expect(visibleRows[0].text()).not.toContain('__encrypted')

		// Now sort descending by id
		await dp.setSortList([{ field: 'id', direction: 'desc' }], true)
		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 100))
		await wrapper.vm.$nextTick()

		// 1. Stale delivered rows cache is cleared and active viewport initiates decryption
		visibleRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const rowsText = visibleRows.map(r => r.text()).join(' ')
		expect(rowsText).toContain('Task #60')
		expect(rowsText).toContain('Secret Info 60')

		// 2. Acceptance Criteria 1 & 2: Raw JSON ciphertext is NEVER dumped into virtual cells post-sort
		expect(rowsText).not.toContain('__encrypted')
		expect(rowsText).not.toContain('ciphertext')
		expect(wrapper.html()).not.toContain('{"__encrypted":true')
	})

	it('renders cell-skeleton placeholder rather than dumping raw JSON ciphertext into un-decrypted virtual cells (BUG-039)', async () => {
		const rawTasks = Array.from({ length: 100 }, (_, i) => ({
			id: i + 1,
			title: `Task #${i + 1}`,
			secretData: `Secret Info ${i + 1}`
		}))

		const dp = new CFlatClientDataProvider({
			pageSize: 10,
			encryption: {
				enabled: true,
				key: 'virtual-scroll-secret-key-32-len!',
				fields: ['secretData']
			}
		})

		await dp.setData(rawTasks)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp as any,
				visibleFields: ['id', 'title', 'secretData'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Simulate scrolling down rapidly to an un-delivered page
		const container = wrapper.find('.datatable-container')
		container.element.scrollTop = 2400 // row 60 (Page 7)
		await container.trigger('scroll')
		await wrapper.vm.$nextTick()

		// Before or during page loading/decryption, if any visible row is still encrypted,
		// it renders .cell-skeleton and NEVER dumps raw JSON ciphertext
		expect(wrapper.html()).not.toContain('{"__encrypted":true')
		expect(wrapper.html()).not.toContain('ciphertext')

		// Allow async page queue to finish decryption
		await new Promise(resolve => setTimeout(resolve, 150))
		await wrapper.vm.$nextTick()

		const scrolledRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const rowsText = scrolledRows.map(r => r.text()).join(' ')
		expect(rowsText).toContain('Task #61')
		expect(rowsText).toContain('Secret Info 61')
	})

	it('immediately re-renders row order and empty state when mutating dataProvider sortList or filter (BUG-044)', async () => {
		const items = [
			{ id: 1, name: 'Zebra', email: 'z@example.com' },
			{ id: 2, name: 'Apple', email: 'a@example.com' },
			{ id: 3, name: 'Mango', email: 'm@example.com' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 300
			},
			global: {
				stubs: {
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KLoader: { template: '<div class="k-loader-stub" />' },
					KCheckbox: { template: '<input type="checkbox" />' },
					KTooltip: { template: '<div><slot /></div>' }
				}
			}
		})

		await wrapper.vm.$nextTick()

		let names = wrapper.findAll('tbody tr:not(.empty-row):not(.k-virtual-spacer) td:nth-child(2)').map(td => td.text())
		expect(names).toEqual(['Zebra', 'Apple', 'Mango'])

		// Mutate sortList directly on provider instance
		dp.setSortList([{ field: 'name', direction: 'asc' }], true)
		await wrapper.vm.$nextTick()

		names = wrapper.findAll('tbody tr:not(.empty-row):not(.k-virtual-spacer) td:nth-child(2)').map(td => td.text())
		expect(names).toEqual(['Apple', 'Mango', 'Zebra'])

		// Mutate filter directly on provider instance
		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Apple' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()

		names = wrapper.findAll('tbody tr:not(.empty-row):not(.k-virtual-spacer) td:nth-child(2)').map(td => td.text())
		expect(names).toEqual(['Apple'])

		// Filter with no matches -> displays empty state
		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Nonexistent' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()

		const emptyState = wrapper.find('tr.empty-row td.empty-state')
		expect(emptyState.exists()).toBe(true)
		expect(emptyState.text().toLowerCase()).toContain('no result found for filter')
	})

	it('mounts KDatatable in virtual mode with paginated CAPIFlatClientDataProvider, progressively accumulating pages on scroll (BUG-050)', async () => {
		const allUsers = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`,
			email: `user${i + 1}@example.com`
		}))

		const mockFetch = vi.fn().mockImplementation((url: string, opts?: any) => {
			const pageNumber = opts?.query?.pageNumber ?? 1
			const pageSize = opts?.query?.pageSize ?? 10
			const start = (pageNumber - 1) * pageSize
			const rows = allUsers.slice(start, start + pageSize)
			return Promise.resolve({ rows, rowCount: 30 })
		})
		;(globalThis as any).$fetch = mockFetch

		const dp = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10
		})

		await dp.setAPIUrl('/api/users')

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(dp.rowCount).toBe(30)
		expect(dp.allData.length).toBe(10)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Initial window renders page 1 rows
		let renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows[0].text()).toContain('User 1')
		expect(dp.allData.length).toBe(10)

		// Scroll down to row 10 (scrollTop = 400)
		const container = wrapper.find('.datatable-container')
		expect(container.exists()).toBe(true)

		container.element.scrollTop = 400
		await container.trigger('scroll')

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 80))
		await wrapper.vm.$nextTick()

		// Verify page 2 and page 3 were accumulated as needed
		expect(dp.allData.length).toBeGreaterThanOrEqual(20)
		expect(dp.allData[0].name).toBe('User 1') // Page 1 preserved!
		expect(dp.allData[10].name).toBe('User 11') // Page 2 present!

		renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const allText = renderedRows.map(r => r.text()).join(' ')
		expect(allText).toContain('User 11')
	})

	it('mounts KDatatable in virtual mode with CFlatServerDataProvider, accumulating pages 1 -> 2 -> 3 on scroll without blank windows (BUG-050)', async () => {
		const dp = new CFlatServerDataProvider({
			idKey: 'id',
			pageSize: 10
		})

		await dp.setPageDataHandler(async (currentPage, pageSize) => {
			const start = (currentPage - 1) * pageSize
			const rows = Array.from({ length: pageSize }, (_, i) => ({
				id: start + i + 1,
				name: `Server User ${start + i + 1}`,
				email: `server${start + i + 1}@example.com`
			}))
			return { rows, rowCount: 30 }
		})

		expect(dp.rowCount).toBe(30)
		expect(dp.allData.length).toBe(10)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Initial window renders Server User 1
		let renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows[0].text()).toContain('Server User 1')

		// Scroll to row 10 (scrollTop = 400)
		const container = wrapper.find('.datatable-container')
		container.element.scrollTop = 400
		await container.trigger('scroll')

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 80))
		await wrapper.vm.$nextTick()

		// Verify accumulation and DOM rendering
		expect(dp.allData.length).toBeGreaterThanOrEqual(20)
		expect(dp.allData[0].name).toBe('Server User 1') // Page 1 preserved!
		expect(dp.allData[10].name).toBe('Server User 11') // Page 2 present!

		renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const allText = renderedRows.map(r => r.text()).join(' ')
		expect(allText).toContain('Server User 11')
	})

	it('mounts KDatatable in virtual mode with CAPIFlatServerDataProvider, accumulating pages on scroll (BUG-050)', async () => {
		const mockFetch = vi.fn().mockImplementation((url: string, opts?: any) => {
			const pageNumber = opts?.query?.pageNumber ?? 1
			const pageSize = opts?.query?.pageSize ?? 10
			const start = (pageNumber - 1) * pageSize
			const rows = Array.from({ length: pageSize }, (_, i) => ({
				id: start + i + 1,
				name: `API Server User ${start + i + 1}`,
				email: `apiserver${start + i + 1}@example.com`
			}))
			return Promise.resolve({ rows, rowCount: 30 })
		})
		;(globalThis as any).$fetch = mockFetch

		const dp = new CAPIFlatServerDataProvider({
			idKey: 'id',
			pageSize: 10
		})

		await dp.setAPIUrl('/api/server-users')

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(dp.rowCount).toBe(30)
		expect(dp.allData.length).toBe(10)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		let renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows[0].text()).toContain('API Server User 1')

		// Scroll to row 10 (scrollTop = 400)
		const container = wrapper.find('.datatable-container')
		container.element.scrollTop = 400
		await container.trigger('scroll')

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 80))
		await wrapper.vm.$nextTick()

		expect(dp.allData.length).toBeGreaterThanOrEqual(20)
		expect(dp.allData[0].name).toBe('API Server User 1')
		expect(dp.allData[10].name).toBe('API Server User 11')

		renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const allText = renderedRows.map(r => r.text()).join(' ')
		expect(allText).toContain('API Server User 11')
	})

	it('prevents duplicate rows via idKey deduplication when server returns full dataset on subsequent page (BUG-050)', async () => {
		const fullDataset = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			name: `Full Dataset User ${i + 1}`,
			email: `fulldataset${i + 1}@example.com`
		}))

		let fetchCount = 0
		const mockFetch = vi.fn().mockImplementation(() => {
			fetchCount++
			if (fetchCount === 1) {
				// Page 1: only first 10 rows
				return Promise.resolve({ rows: fullDataset.slice(0, 10), rowCount: 30 })
			}
			// Page 2: server returns the FULL dataset (all 30 rows)
			return Promise.resolve({ rows: fullDataset, rowCount: 30 })
		})
		;(globalThis as any).$fetch = mockFetch

		const dp = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10
		})

		await dp.setAPIUrl('/api/full-users')
		expect(dp.allData.length).toBe(10)

		// loadMore simulates page 2 fetch returning full dataset
		await dp.loadMore()

		// Deduplication ensures exactly 30 unique rows in allData (no duplicate ids 1..10)
		expect(dp.allData.length).toBe(30)
		const ids = dp.allData.map(r => (r as any).id)
		const uniqueIds = new Set(ids)
		expect(uniqueIds.size).toBe(30)
	})
})


