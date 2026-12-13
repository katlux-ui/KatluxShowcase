import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import KTreeCell from '#toolkit/presets/default/components/KTreeView/KTreeCell.vue'

describe('KTreeCell.vue', () => {
	const global = {
		stubs: { KIcon: true }
	}

	it('renders toggle button when hasChildren is true and handles click/keydown', async () => {
		const toggle = vi.fn()
		const w = mount(KTreeCell, {
			props: { value: 'Node A', depth: 1, hasChildren: true, isExpanded: false, toggle },
			global
		})
		const btn = w.find('.tree-toggle')
		expect(btn.exists()).toBe(true)
		await btn.trigger('click')
		await btn.trigger('keydown.enter')
		await btn.trigger('keydown.space')
		expect(toggle).toHaveBeenCalledTimes(3)
	})

	it('renders spacer when hasChildren is false', () => {
		const w = mount(KTreeCell, {
			props: { value: 'Leaf', depth: 2, hasChildren: false, isExpanded: true, toggle: vi.fn() },
			global
		})
		expect(w.find('.tree-toggle').exists()).toBe(false)
		expect(w.find('.tree-spacer').exists()).toBe(true)
		expect(w.find('.tree-content').text()).toBe('Leaf')
	})
})

