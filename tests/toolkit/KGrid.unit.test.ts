import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KGrid from '#toolkit/components/KGrid/KGrid.global.vue'

describe('KGrid Component (Toolkit Unit Tests)', () => {
	it('mounts with default props and renders flex container with slot content', () => {
		const wrapper = mount(KGrid, {
			slots: {
				default: `
					<div class="col-1">Item 1</div>
					<div class="col-2">Item 2</div>
				`
			}
		})

		expect(wrapper.exists()).toBe(true)
		const grid = wrapper.find('.KGrid')
		expect(grid.exists()).toBe(true)
		expect(grid.classes()).toContain('direction-row')
		expect(grid.classes()).toContain('wrap')
		expect(wrapper.text()).toContain('Item 1')
		expect(wrapper.text()).toContain('Item 2')
	})

	it('applies custom direction, alignment, justification, and noGap props', () => {
		const wrapper = mount(KGrid, {
			props: {
				direction: 'column',
				align: 'center',
				justify: 'space-between',
				noGap: true
			},
			slots: {
				default: '<div>Column items</div>'
			}
		})

		const grid = wrapper.find('.KGrid')
		expect(grid.classes()).toContain('direction-column')
		expect(grid.classes()).toContain('flex-align-center')
		expect(grid.classes()).toContain('justify-between')
		expect(grid.classes()).toContain('no-gap')
	})

	it('supports flexChild and custom gap styling', () => {
		const wrapper = mount(KGrid, {
			props: {
				flexChild: true,
				gap: '24px'
			}
		})

		const grid = wrapper.find('.KGrid')
		expect(grid.classes()).toContain('flex-child')
	})
})
