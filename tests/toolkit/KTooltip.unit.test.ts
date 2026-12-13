import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import KTooltip from '#toolkit/components/KTooltip/KTooltip.global.vue'

describe('KTooltip Component (Toolkit Unit Tests)', () => {
	it('mounts wrapper with default trigger slot', () => {
		const wrapper = mount(KTooltip, {
			props: {
				text: 'Helpful information'
			},
			slots: {
				default: '<button class="trigger-btn">Hover over me</button>'
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.trigger-btn').text()).toBe('Hover over me')
	})

	it('shows tooltip on mouseenter and hides on mouseleave', async () => {
		const wrapper = mount(KTooltip, {
			props: {
				text: 'Tooltip prompt'
			},
			slots: {
				default: '<button class="trigger-btn">Hover</button>'
			},
			attachTo: document.body
		})

		const trigger = wrapper.find('.KTooltip-wrapper')
		await trigger.trigger('mouseenter')
		await nextTick()

		const tooltip = document.body.querySelector('.KTooltip')
		expect(tooltip).not.toBeNull()
		expect(tooltip?.textContent).toContain('Tooltip prompt')

		await trigger.trigger('mouseleave')
		await nextTick()

		expect(document.body.querySelector('.KTooltip')).toBeNull()
		wrapper.unmount()
	})

	it('respects disabled prop and prevents showing tooltip', async () => {
		const wrapper = mount(KTooltip, {
			props: {
				text: 'Should not appear',
				disabled: true
			},
			slots: {
				default: '<button>Disabled Tooltip</button>'
			},
			attachTo: document.body
		})

		const trigger = wrapper.find('.KTooltip-wrapper')
		await trigger.trigger('mouseenter')
		await nextTick()

		expect(document.body.querySelector('.KTooltip')).toBeNull()
		wrapper.unmount()
	})

	it('renders custom content slot', async () => {
		const wrapper = mount(KTooltip, {
			slots: {
				default: '<button>Trigger</button>',
				content: '<strong class="custom-tip">Custom Rich Tip</strong>'
			},
			attachTo: document.body
		})

		const trigger = wrapper.find('.KTooltip-wrapper')
		await trigger.trigger('mouseenter')
		await nextTick()

		const tip = document.body.querySelector('.custom-tip')
		expect(tip).not.toBeNull()
		expect(tip?.textContent).toBe('Custom Rich Tip')

		wrapper.unmount()
	})

	describe('Keyboard Interaction', () => {
		it('shows tooltip on keyboard focusin and hides on focusout', async () => {
			const wrapper = mount(KTooltip, {
				props: {
					text: 'Focus tooltip prompt'
				},
				slots: {
					default: '<button class="trigger-btn">Focus target</button>'
				},
				attachTo: document.body
			})

			const triggerBtn = wrapper.find('.trigger-btn')
			;(triggerBtn.element as HTMLButtonElement).focus()
			await triggerBtn.trigger('focusin')
			await nextTick()

			const tooltip = document.body.querySelector('.KTooltip')
			expect(tooltip).not.toBeNull()
			expect(tooltip?.textContent).toContain('Focus tooltip prompt')

			await triggerBtn.trigger('focusout')
			await nextTick()

			expect(document.body.querySelector('.KTooltip')).toBeNull()
			wrapper.unmount()
		})

		it('does not show tooltip on focusin when disabled', async () => {
			const wrapper = mount(KTooltip, {
				props: {
					text: 'Disabled focus tip',
					disabled: true
				},
				slots: {
					default: '<button class="trigger-btn">Disabled target</button>'
				},
				attachTo: document.body
			})

			const triggerBtn = wrapper.find('.trigger-btn')
			await triggerBtn.trigger('focusin')
			await nextTick()

			expect(document.body.querySelector('.KTooltip')).toBeNull()
			wrapper.unmount()
		})

		it('keeps tooltip open across Escape, Enter, and Space keydown until focusout', async () => {
			const wrapper = mount(KTooltip, {
				props: {
					text: 'Persistent focus tooltip'
				},
				slots: {
					default: '<button class="trigger-btn">Action</button>'
				},
				attachTo: document.body
			})

			const tooltipWrapper = wrapper.find('.KTooltip-wrapper')
			const triggerBtn = wrapper.find('.trigger-btn')
			await triggerBtn.trigger('focusin')
			await nextTick()
			expect(document.body.querySelector('.KTooltip')).not.toBeNull()

			for (const key of ['Escape', 'Enter', ' ']) {
				await triggerBtn.trigger('keydown', { key })
				await tooltipWrapper.trigger('keydown', { key })
			}
			await nextTick()
			expect(document.body.querySelector('.KTooltip')).not.toBeNull()

			await triggerBtn.trigger('focusout')
			await nextTick()
			expect(document.body.querySelector('.KTooltip')).toBeNull()
			wrapper.unmount()
		})
	})
})

