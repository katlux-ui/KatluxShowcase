import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, provide, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useKTabItemLogic, type KTabItemProps } from '#toolkit/components/KTabs/KTabItem.logic'

describe('useKTabItemLogic Unit Tests', () => {
	it('handles isolated execution gracefully without provider context', () => {
		const { isOpen } = useKTabItemLogic({ title: 'Test Tab', isOpen: true })
		expect(isOpen.value).toBe(true)

		const { isOpen: isOpenFalse } = useKTabItemLogic({ title: 'Inactive Tab', isOpen: false })
		expect(isOpenFalse.value).toBe(false)
	})

	it('registers with parent tab provider and reflects open state', () => {
		const registerMock = vi.fn(() => 0)
		const unregisterMock = vi.fn()
		const toggleMock = vi.fn()
		const isOpenMock = vi.fn((idx: number) => idx === 0)

		const TestConsumer = defineComponent({
			props: ['title', 'isOpen'],
			setup(props) {
				return useKTabItemLogic(props as KTabItemProps)
			},
			render() {
				return h('div', { class: this.isOpen ? 'open' : 'closed' })
			}
		})

		const ParentWrapper = defineComponent({
			setup() {
				provide('tabRegister', registerMock)
				provide('tabUnregister', unregisterMock)
				provide('tabGetIndex', () => 0)
				provide('tabToggle', toggleMock)
				provide('tabIsOpen', isOpenMock)
				provide('tabIsControlled', () => false)
				return () => h(TestConsumer, { title: 'Tab 1', isOpen: true })
			}
		})

		const wrapper = mount(ParentWrapper)
		expect(registerMock).toHaveBeenCalled()
		expect(wrapper.find('.open').exists()).toBe(true)

		wrapper.unmount()
		expect(unregisterMock).toHaveBeenCalled()
	})

	it('does not force toggle on initial mount if parent is controlled', () => {
		const toggleMock = vi.fn()
		const registerMock = vi.fn(() => 0)
		const isOpenMock = vi.fn(() => false)

		const TestConsumer = defineComponent({
			props: ['title', 'isOpen'],
			setup(props) {
				return useKTabItemLogic(props as KTabItemProps)
			},
			render() {
				return h('div')
			}
		})

		const ParentWrapper = defineComponent({
			setup() {
				provide('tabRegister', registerMock)
				provide('tabUnregister', vi.fn())
				provide('tabGetIndex', () => 0)
				provide('tabToggle', toggleMock)
				provide('tabIsOpen', isOpenMock)
				// Parent is controlled via v-model
				provide('tabIsControlled', () => true)
				return () => h(TestConsumer, { title: 'Tab 1', isOpen: true })
			}
		})

		mount(ParentWrapper)
		expect(registerMock).toHaveBeenCalled()
		// Since parent is controlled, child's initial isOpen: true does NOT call toggle
		expect(toggleMock).not.toHaveBeenCalled()
	})
})
