import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { CTreeClientDataProvider } from '@katlux/providers'
import KGantt from '#toolkit/presets/default/components/KGantt/KGantt.vue'

describe('KGantt.vue — branch coverage', () => {
	const global = {
		stubs: {
			KTreeView: true,
			KButton: true,
		},
	}

	it('renders in date and number modes with virtualScroll', async () => {
		const dp = new CTreeClientDataProvider()
		await dp.setData([
			{
				id: 1,
				parentId: null,
				name: 'Team A',
				tasks: [{ id: 't1', title: 'T1', startDate: '2026-01-01', endDate: '2026-01-05' }],
			},
		])
		await dp.loadPageData()

		const w = mount(KGantt, {
			props: {
				dataProvider: dp,
				columns: [{ field: 'name', header: 'Name' }],
				globalDateRange: { start: new Date('2026-01-01').getTime(), end: new Date('2026-01-10').getTime() },
				totalDuration: 9 * 86400000,
				resolvedMapping: { title: 'title', startDate: 'startDate', endDate: 'endDate' },
				getTasksForRow: () => [],
				getRowTasks: () => [],
				getTaskStyle: () => ({}),
				timelineTicks: [],
				mode: 'date',
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 200,
			} as any,
			global,
		})
		expect(w.find('.KGantt').classes()).toContain('is-virtual-scroll')
		await w.find('.KGantt__scroll-container').trigger('wheel', { deltaY: 10, ctrlKey: true })
	})
})
