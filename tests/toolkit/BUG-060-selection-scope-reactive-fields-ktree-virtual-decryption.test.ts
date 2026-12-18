import { describe, it, expect, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref, nextTick } from 'vue'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KDatatableModern from '#preset-modern/components/KDatatable/KDatatable.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'
import KCheckboxDefault from '#toolkit/presets/default/components/KCheckbox/KCheckbox.vue'
import KBulkActionsGlobal from '#toolkit/components/KBulkActions/KBulkActions.global.vue'
import KTree from '#toolkit/components/KTree/KTree.global.vue'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'
import type { IKDatatableAction } from '#providers/types'

describe('BUG-060: Toolkit Selection Scope, Reactive Fields & KTree Virtual Decryption', () => {
	const origUseAppConfig = (globalThis as any).useAppConfig

	afterEach(() => {
		;(globalThis as any).useAppConfig = origUseAppConfig
		clearPresetComponentCache()
	})
	const defaultStubs = {
		KGrid: { template: '<div class="k-grid"><slot /></div>' },
		KLoader: { template: '<div class="k-loader" />' },
		KTooltip: { template: '<div><slot /></div>' },
		KButton: { template: '<button class="k-btn" @click="$emit(\'click\')"><slot /></button>' },
		KIcon: { template: '<i />' },
		KPagination: { template: '<div class="k-pagination" />' }
	}

	describe('1. KDatatable + KBulkActions in virtualScroll mode with dataset select-all', () => {
		it('passes isAllSelected flag and unselectedRows to bulk actions without materializing all rows', async () => {
			const items = Array.from({ length: 25 }, (_, i) => ({
				id: i + 1,
				name: `User ${i + 1}`,
				role: 'Admin'
			}))

			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			await dp.setData(items)

			let receivedRows: any = null
			let receivedSelectAll: boolean | null = null

			const bulkAction: IKDatatableAction = {
				label: 'Export Selected',
				action: (rows: any, selectAll: boolean, _filter: any) => {
					receivedRows = rows
					receivedSelectAll = selectAll
				}
			}

			const Harness = defineComponent({
				components: {
					KDatatable: KDatatableGlobal,
					KCheckbox: KCheckboxDefault,
					KBulkActions: KBulkActionsGlobal
				},
				setup() {
					const selectedRows = ref<any[]>([])
					const selectAll = ref(false)
					const unselectedRows = ref<any[]>([])
					return { dp, selectedRows, selectAll, unselectedRows, bulkAction }
				},
				template: `
					<KDatatable
						:dataProvider="dp"
						:visibleFields="['id', 'name', 'role']"
						:bulkActions="[bulkAction]"
						:virtualScroll="true"
						:itemHeight="40"
						:viewportHeight="200"
						v-model:selectedRows="selectedRows"
						v-model:selectAll="selectAll"
						v-model:unselectedRows="unselectedRows"
					/>
				`
			})

			const wrapper = mount(Harness, {
				global: {
					components: {
						KCheckbox: KCheckboxDefault,
						KBulkActions: KBulkActionsGlobal
					},
					stubs: defaultStubs
				}
			})

			await nextTick()
			await nextTick()

			// Select All
			const headerInput = wrapper.find('thead th.check input[type="checkbox"]')
			expect(headerInput.exists()).toBe(true)
			await headerInput.trigger('change')
			await nextTick()
			await nextTick()

			expect(wrapper.vm.selectAll).toBe(true)

			// Click bulk action button
			const bulkBtn = wrapper.find('.k-bulk-actions button.k-btn')
			expect(bulkBtn.exists()).toBe(true)
			await bulkBtn.trigger('click')
			await nextTick()

			// Verified: flag is passed, no thousands of materialized rows
			expect(receivedSelectAll).toBe(true)
			expect(receivedRows.isAllSelected).toBe(true)
			expect(receivedRows.unselectedRows.length).toBe(0)

			// Now exclude row 1
			const row1Checkbox = wrapper.find('tbody tr td.check input[type="checkbox"]')
			await row1Checkbox.trigger('change')
			await nextTick()
			await nextTick()

			expect(wrapper.vm.unselectedRows.length).toBe(1)
			expect(wrapper.vm.unselectedRows[0].id).toBe(1)

			// Trigger bulk action again: should receive selectAll = true and unselectedRows containing User 1
			await bulkBtn.trigger('click')
			await nextTick()

			expect(receivedSelectAll).toBe(true)
			expect(receivedRows.unselectedRows.length).toBe(1)
			expect(receivedRows.unselectedRows[0].id).toBe(1)
			expect(receivedRows.unselectedRowKeys).toContain(1)
		})
	})

	describe('2. KDatatable mounted without visibleFields where dataProvider.fields is populated asynchronously', () => {
		it('reactively renders columns when dataProvider.fields populates on default preset', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 10 })

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					virtualScroll: false
				},
				global: {
					stubs: {
						...defaultStubs,
						KCheckbox: KCheckboxDefault
					}
				}
			})

			await wrapper.vm.$nextTick()

			// Initially, no visibleFields provided and dataProvider has no data -> 0 data headers
			let headers = wrapper.findAll('thead th[data-field]')
			expect(headers.length).toBe(0)

			// Asynchronously set data, populating dp.fields
			await dp.setData([
				{ id: 101, username: 'jdoe', email: 'jdoe@test.com', status: 'Active' }
			])
			await wrapper.vm.$nextTick()
			await wrapper.vm.$nextTick()

			// Now data headers are rendered reactively from dpFields
			headers = wrapper.findAll('thead th[data-field]')
			expect(headers.length).toBe(4)
			const renderedFields = headers.map(h => h.attributes('data-field'))
			expect(renderedFields).toEqual(['id', 'username', 'email', 'status'])
		})

		it('reactively renders columns when dataProvider.fields populates on modern preset', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 10 })

			registerPresetComponents('modern', {
				'./components/KDatatable/KDatatable.vue': KDatatableModern
			})
			;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					virtualScroll: true
				},
				global: {
					stubs: {
						...defaultStubs,
						KCheckbox: KCheckboxDefault
					}
				}
			})

			await wrapper.vm.$nextTick()

			let headers = wrapper.findAll('thead th[data-field]')
			expect(headers.length).toBe(0)

			await dp.setData([
				{ sku: 'A1', title: 'Product 1', price: 99 }
			])
			await wrapper.vm.$nextTick()
			await wrapper.vm.$nextTick()

			headers = wrapper.findAll('thead th[data-field]')
			expect(headers.length).toBe(3)
			const renderedFields = headers.map(h => h.attributes('data-field'))
			expect(renderedFields).toEqual(['sku', 'title', 'price'])
		})
	})

	describe('3. KTree in virtualScroll mode bound to encrypted CTreeClientDataProvider', () => {
		it('returns decrypted node data in allVisibleRows and triggers window decryption for visible nodes', async () => {
			const secretKey = 'tree-virtual-decrypt-secret32!!'
			const treeData = [
				{ id: 1, parentId: null, name: 'Root Category', confidential: 'SECRET-ROOT' },
				{ id: 2, parentId: 1, name: 'Subcategory A', confidential: 'SECRET-A' },
				{ id: 3, parentId: 1, name: 'Subcategory B', confidential: 'SECRET-B' },
				{ id: 4, parentId: 2, name: 'Item A-1', confidential: 'SECRET-A1' },
				{ id: 5, parentId: 2, name: 'Item A-2', confidential: 'SECRET-A2' },
				{ id: 6, parentId: 3, name: 'Item B-1', confidential: 'SECRET-B1' },
				{ id: 7, parentId: 3, name: 'Item B-2', confidential: 'SECRET-B2' }
			]

			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 3, // Small page size so only initial 3 rows are decrypted on first load
				expandedByDefault: true,
				encryption: {
					enabled: true,
					key: secretKey,
					fields: ['confidential']
				}
			})

			await dp.setData(treeData)

			// 1. Initial pageData has decrypted rows for page 1 (indices 0..2)
			expect((dp.pageData[0] as any).confidential).toBe('SECRET-ROOT')
			expect((dp.pageData[1] as any).confidential).toBe('SECRET-A')
			expect((dp.pageData[2] as any).confidential).toBe('SECRET-A1')

			// 2. Resolve a range beyond page 1 (indices 3..6)
			const windowRows = await dp.resolveRangeRows(3, 7)
			expect(windowRows.length).toBe(4)
			expect((windowRows[0] as any).confidential).toBe('SECRET-A2')
			expect((windowRows[1] as any).confidential).toBe('SECRET-B')
			expect((windowRows[2] as any).confidential).toBe('SECRET-B1')
			expect((windowRows[3] as any).confidential).toBe('SECRET-B2')

			// 3. allVisibleRows reflects the newly decrypted nodes
			const allRows = dp.allVisibleRows
			expect(allRows.length).toBe(7)
			expect((allRows[2] as any).confidential).toBe('SECRET-A1')
			expect((allRows[3] as any).confidential).toBe('SECRET-A2')
			expect((allRows[4] as any).confidential).toBe('SECRET-B')

			// 4. Mount KTree in virtualScroll mode
			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: 32,
					viewportHeight: 400,
					labelField: 'name'
				},
				global: {
					stubs: {
						KLoader: { template: '<div class="k-loader-stub" />' },
						KCheckbox: { template: '<input type="checkbox" class="k-checkbox-stub" />' },
						KIcon: { template: '<i class="k-icon-stub" />' }
					}
				}
			})

			await wrapper.vm.$nextTick()
			await wrapper.vm.$nextTick()

			// Verify tree items rendered in virtual mode with plaintext names
			expect(wrapper.text()).toContain('Root Category')
			expect(wrapper.text()).toContain('Subcategory A')
			expect(wrapper.text()).toContain('Item A-1')
		})
	})
})
