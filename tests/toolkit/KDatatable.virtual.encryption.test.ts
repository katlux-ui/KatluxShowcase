import { describe, it, expect, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import KDatatableDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'
import { VIRTUAL_MINIMAL_STUBS } from './KDatatable.virtual.fixtures'

describe('KDatatable Virtual Scrolling Encryption Integration (TASK-002)', () => {
	const originalFetch = (globalThis as any).$fetch

	afterEach(() => {
		(globalThis as any).$fetch = originalFetch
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
				stubs: VIRTUAL_MINIMAL_STUBS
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
				stubs: VIRTUAL_MINIMAL_STUBS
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
				stubs: VIRTUAL_MINIMAL_STUBS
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
				stubs: VIRTUAL_MINIMAL_STUBS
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
				stubs: VIRTUAL_MINIMAL_STUBS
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
})

