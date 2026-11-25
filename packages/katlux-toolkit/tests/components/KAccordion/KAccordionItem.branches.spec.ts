import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useKAccordionItemLogic } from '../../../src/runtime/components/KAccordion/KAccordionItem.logic'

describe('KAccordionItem.logic branch coverage', () => {
	it('handles mount, unmount, watch(isOpen), and toggleAccordion with provided accordion context', async () => {
		const unregister = vi.fn()
		const register = vi.fn(() => unregister)
		const toggle = vi.fn()
		let openState = false
		const isOpenFn = vi.fn(() => openState)

		const Comp = defineComponent({
			props: { title: { type: String, required: true }, isOpen: Boolean },
			setup(props) {
				return useKAccordionItemLogic(props)
			},
			render() {
				return h('div')
			}
		})

		const wrapper = mount(Comp, {
			props: { title: 'Sec1', isOpen: true },
			global: {
				provide: {
					accordionRegister: register,
					accordionToggle: toggle,
					accordionIsOpen: isOpenFn
				}
			}
		})

		await nextTick()
		expect(register).toHaveBeenCalledWith('Sec1', {})
		expect(toggle).toHaveBeenCalledWith('Sec1')

		// Watch: shouldBeOpen = false while currentlyOpen = true
		openState = true
		await wrapper.setProps({ isOpen: false })
		expect(toggle).toHaveBeenCalledTimes(2)

		// Watch: shouldBeOpen = true while currentlyOpen = false
		openState = false
		await wrapper.setProps({ isOpen: true })
		expect(toggle).toHaveBeenCalledTimes(3)

		wrapper.vm.toggleAccordion()
		expect(toggle).toHaveBeenCalledTimes(4)

		wrapper.unmount()
		expect(unregister).toHaveBeenCalledTimes(1)
	})

	it('falls back to props.isOpen when accordion context is not provided', () => {
		const Comp = defineComponent({
			props: { title: { type: String, required: true }, isOpen: Boolean },
			setup(props) {
				return useKAccordionItemLogic(props)
			},
			render() {
				return h('div')
			}
		})

		const wrapper = mount(Comp, { props: { title: 'Sec2', isOpen: true } })
		expect(wrapper.vm.isOpen).toBe(true)
		wrapper.vm.toggleAccordion()
		wrapper.unmount()
	})
})

