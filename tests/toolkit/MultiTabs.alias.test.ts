import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import MultiTabs from '../../packages/katlux-toolkit/src/runtime/components/KMultiTabs/MultiTabs.global.vue'

describe('MultiTabs Component Alias', () => {
	it('mounts MultiTabs, emits deprecation warning, and renders tabs', () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const wrapper = mount(MultiTabs, {
			props: {
				modelValue: [
					{
						id: 'main',
						tabs: [
							{ id: 'tab1', title: 'Dashboard' },
							{ id: 'tab2', title: 'Settings' }
						]
					}
				]
			}
		})

		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining('<MultiTabs> is deprecated and will be removed in a future release. Use <KMultiTabs> instead.')
		)
		expect(wrapper.exists()).toBe(true)

		warnSpy.mockRestore()
	})
})
