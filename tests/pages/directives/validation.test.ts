import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import ValidationPage from '~/pages/directives/validation/index.vue'
import KTextbox from '#toolkit/components/KTextbox/KTextbox.global.vue'
import KLoader from '#toolkit/components/KLoader/KLoader.global.vue'

describe('Validation Directive Page (apps/showcase/pages/directives/validation/index.vue)', () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	const mountValidationPage = () =>
		mount(ValidationPage, {
			global: {
				components: {
					KTextbox,
					KLoader
				},
				stubs: {
					KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
					KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
					ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
					CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
					KCombobox: { template: '<div class="k-combobox-stub"></div>' },
					KMaskTextbox: { template: '<div class="k-mask-textbox-stub"></div>' },
					KTextarea: { template: '<div class="k-textarea-stub"></div>' },
					KCheckbox: { template: '<div class="k-checkbox-stub"></div>' },
					KRadiobox: { template: '<div class="k-radiobox-stub"></div>' },
					KDatePicker: { template: '<div class="k-datepicker-stub"></div>' },
					KButton: { template: '<button class="k-button-stub"><slot /></button>' },
					KAlert: { template: '<div class="k-alert-stub"><slot /></div>' },
					KIcon: { template: '<span class="k-icon-stub"></span>' },
					NuxtLink: { template: '<a><slot /></a>' }
				}
			}
		})

	it('shows inline loader during debounced username check and resolves conflict with "Username is already taken"', async () => {
		const wrapper = mountValidationPage()
		const asyncField = wrapper
			.findAll('.field-wrapper')
			.find((el) => el.text().includes('Check Username Availability'))

		expect(asyncField).toBeDefined()
		const input = asyncField!.find('.KTextbox input')
		expect(asyncField!.find('.KTextbox .KLoader').exists()).toBe(false)

		await input.setValue('admin')
		await nextTick()

		// Inline loader appears immediately inside .KTextbox while debounced check is in-flight
		expect(asyncField!.find('.KTextbox').classes()).toContain('is-loading')
		expect(asyncField!.find('.KTextbox .KLoader.is-loading').exists()).toBe(true)

		// Advance past 450ms debounce timer
		vi.advanceTimersByTime(500)
		await nextTick()

		expect(asyncField!.find('.KTextbox .KLoader').exists()).toBe(false)
		expect(asyncField!.find('.KTextbox').classes()).toContain('is-error')
		expect(asyncField!.find('.validation-text').text()).toBe('Username is already taken')
	})

	it('resolves non-reserved username to success state and clears inline loader', async () => {
		const wrapper = mountValidationPage()
		const asyncField = wrapper
			.findAll('.field-wrapper')
			.find((el) => el.text().includes('Check Username Availability'))

		expect(asyncField).toBeDefined()
		const input = asyncField!.find('.KTextbox input')

		await input.setValue('ada_lovelace')
		await nextTick()
		expect(asyncField!.find('.KTextbox .KLoader.is-loading').exists()).toBe(true)

		vi.advanceTimersByTime(500)
		await nextTick()

		expect(asyncField!.find('.KTextbox .KLoader').exists()).toBe(false)
		expect(asyncField!.find('.KTextbox').classes()).toContain('is-success')
		expect(asyncField!.find('.validation-text').text()).toContain('available')
	})
})

