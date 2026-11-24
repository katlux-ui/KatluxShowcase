import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import KTabs from '#toolkit/presets/default/components/KTabs/KTabs.vue'

describe('KTabs.vue — branch coverage', () => {
	const global = {
		stubs: {
			KPanel: { template: '<div><slot name="header" /><slot /></div>' },
			KGrid: { template: '<div><slot /></div>' },
			KButton: { template: '<button @click="$emit(\'click\', $event)" @keydown="$emit(\'keydown\', $event)"><slot /></button>' },
		},
	}

	it('renders tabs, handles click and keydown', async () => {
		const toggleItem = vi.fn()
		const onTabKeyDown = vi.fn(() => 1)
		const w = mount(KTabs, {
			props: {
				items: [{ title: 'Tab 1' }, { title: 'Tab 2' }],
				toggleItem,
				isOpen: (i: number) => i === 0,
				onTabKeyDown,
			},
			global,
		})
		const btns = w.findAll('.k-tab-btn')
		expect(btns).toHaveLength(2)
		await btns[1].trigger('click')
		expect(toggleItem).toHaveBeenCalledWith(1)
		await btns[0].trigger('keydown', { key: 'ArrowRight' })
		expect(onTabKeyDown).toHaveBeenCalled()
	})
})

