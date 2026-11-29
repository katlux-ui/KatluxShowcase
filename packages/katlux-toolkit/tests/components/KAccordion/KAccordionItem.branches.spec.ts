import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useKAccordionItemLogic } from '../../../src/runtime/components/KAccordion/KAccordionItem.logic'

describe('KAccordionItem.logic branch coverage', () => {
	it('handles mount, unmount, watch(isOpen), and toggleAccordion with provided accordion context', async () => {
		const unregister = vi.fn()
		const register = vi.fn(() => unregister)
		let openState = false
		const toggle = vi.fn(() => {
			openState = !openState
		})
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
		expect(toggle).toHaveBeenCalledTimes(1)
		expect(toggle).toHaveBeenLastCalledWith('Sec1')
		expect(openState).toBe(true)

		// Watch: shouldBeOpen = false while currentlyOpen = true -> toggles closed
		await wrapper.setProps({ isOpen: false })
		expect(toggle).toHaveBeenCalledTimes(2)
		expect(toggle).toHaveBeenLastCalledWith('Sec1')
		expect(openState).toBe(false)

		// Watch: shouldBeOpen = true while currentlyOpen = false -> toggles open
		await wrapper.setProps({ isOpen: true })
		expect(toggle).toHaveBeenCalledTimes(3)
		expect(toggle).toHaveBeenLastCalledWith('Sec1')
		expect(openState).toBe(true)

		// Watch: shouldBeOpen matches current openState -> does not toggle redundantly
		openState = false
		await wrapper.setProps({ isOpen: false })
		expect(toggle).toHaveBeenCalledTimes(3)

		// Direct toggleAccordion invokes accordionToggle with the item title
		wrapper.vm.toggleAccordion()
		expect(toggle).toHaveBeenCalledTimes(4)
		expect(toggle).toHaveBeenLastCalledWith('Sec1')
		expect(openState).toBe(true)

		wrapper.unmount()
		expect(unregister).toHaveBeenCalledTimes(1)
	})

	it('falls back to props.isOpen when accordion context is not provided', async () => {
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

		// Without accordionToggle provided, toggleAccordion is a safe no-op leaving props.isOpen intact
		wrapper.vm.toggleAccordion()
		expect(wrapper.vm.isOpen).toBe(true)

		await wrapper.setProps({ isOpen: false })
		expect(wrapper.vm.isOpen).toBe(false)

		wrapper.unmount()
	})
})

