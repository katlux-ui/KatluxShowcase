import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import KBulkActions from '#toolkit/components/KBulkActions/KBulkActions.global.vue'
import type { IKDatatableAction } from '@katlux/providers'

describe('KBulkActions Component (Toolkit Unit Tests)', () => {
	it('mounts and renders action buttons when 3 or fewer actions are provided', () => {
		const actions: IKDatatableAction[] = [
			{ label: 'Export', action: vi.fn() },
			{ label: 'Delete', action: vi.fn(), type: 'danger' }
		]

		const wrapper = mount(KBulkActions, {
			props: {
				bulkActions: actions,
				selectedRows: [{ id: 1 }, { id: 2 }],
				selectAll: false
			}
		})

		expect(wrapper.exists()).toBe(true)
		const buttons = wrapper.findAll('.k-bulk-actions button')
		expect(buttons.length).toBeGreaterThanOrEqual(2)
		expect(wrapper.text()).toContain('Export')
		expect(wrapper.text()).toContain('Delete')
	})

	it('disables actions when no rows are selected and selectAll is false', () => {
		const actions: IKDatatableAction[] = [
			{ label: 'Archive', action: vi.fn() }
		]

		const wrapper = mount(KBulkActions, {
			props: {
				bulkActions: actions,
				selectedRows: [],
				selectAll: false
			}
		})

		const btn = wrapper.find('.k-bulk-actions button')
		expect(btn.attributes('disabled')).toBeDefined()
	})

	it('enables actions and executes callback when clicked with selected rows', async () => {
		const exportFn = vi.fn()
		const actions: IKDatatableAction[] = [
			{ label: 'Export All', action: exportFn }
		]

		const wrapper = mount(KBulkActions, {
			props: {
				bulkActions: actions,
				selectedRows: [{ id: 10 }],
				selectAll: false
			}
		})

		const btn = wrapper.find('.k-bulk-actions button')
		expect(btn.attributes('disabled')).toBeUndefined()

		await btn.trigger('click')
		expect(exportFn).toHaveBeenCalled()
	})
})

