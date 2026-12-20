import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import KPagination from '#preset-modern/components/KPagination/KPagination.vue'
import KTextarea from '#preset-modern/components/KTextarea/KTextarea.vue'
import KCheckbox from '#preset-modern/components/KCheckbox/KCheckbox.vue'
import KRadiobox from '#preset-modern/components/KRadiobox/KRadiobox.vue'
import KTextbox from '#preset-modern/components/KTextbox/KTextbox.vue'
import KBulkActions from '#preset-modern/components/KBulkActions/KBulkActions.vue'
import KSlider from '#preset-modern/components/KSlider/KSlider.vue'
import KRangeSlider from '#preset-modern/components/KRangeSlider/KRangeSlider.vue'
import KMaskTextbox from '#preset-modern/components/KMaskTextbox/KMaskTextbox.vue'

describe('Modern Preset Components Suite (packages/katlux-preset-modern)', () => {
	describe('KPagination', () => {
		it('renders navigation list with WAI-ARIA and triggers navigation callbacks', async () => {
			const goToPrev = vi.fn()
			const goToNext = vi.fn()
			const pageClicked = vi.fn()

			const wrapper = mount(KPagination, {
				props: {
					currentPage: 2,
					dp: new CFlatClientDataProvider(),
					totalPages: 5,
					getPageHref: (page: number) => `/page/${page}`,
					visiblePages: [1, 2, 3, 4, 5],
					showPrevButton: true,
					showNextButton: true,
					showFirstEllipsis: false,
					showLastEllipsis: false,
					pageClicked,
					goToPrev,
					goToNext,
					goToFirst: vi.fn(),
					goToLast: vi.fn()
				},
				global: {
					stubs: {
						KButton: {
							props: ['type', 'disabled', 'href'],
							template: '<button class="k-btn-stub" :data-type="type" :disabled="disabled"><slot /></button>'
						}
					}
				}
			})

			expect(wrapper.find('nav[aria-label="Pagination Navigation"]').exists()).toBe(true)

			const buttons = wrapper.findAll('.k-btn-stub')
			expect(buttons.length).toBe(7) // prev, 1, 2, 3, 4, 5, next

			// Click prev button
			await buttons[0].trigger('click')
			expect(goToPrev).toHaveBeenCalledTimes(1)

			// Click page 3
			await buttons[3].trigger('click')
			expect(pageClicked).toHaveBeenCalledWith(3)

			// Click next button
			await buttons[6].trigger('click')
			expect(goToNext).toHaveBeenCalledTimes(1)
		})
	})

	describe('KTextarea', () => {
		it('renders validation classes and validationText correctly', () => {
			const wrapper = mount(KTextarea, {
				props: {
					placeholder: 'Enter notes',
					rows: 4,
					validation: 'error',
					validationText: 'Field is required'
				}
			})

			expect(wrapper.find('textarea.modern-textarea').classes()).toContain('is-error')
			expect(wrapper.find('.validation-text').text()).toBe('Field is required')
			expect(wrapper.find('.validation-text').classes()).toContain('is-error')
		})
	})

	describe('KCheckbox', () => {
		it('supports keyboard space toggling and WAI-ARIA attributes for boolean model', async () => {
			const model = ref(false)
			const wrapper = mount(KCheckbox, {
				props: {
					model: model.value,
					checkboxValue: true,
					isDisabled: false,
					label: 'Accept Terms',
					'onUpdate:model': (val: any) => { model.value = val }
				},
				global: {
					stubs: {
						KIcon: { template: '<span class="k-icon-stub"></span>' }
					}
				}
			})

			const label = wrapper.find('label.modern-checkbox')
			expect(label.attributes('role')).toBe('checkbox')
			expect(label.attributes('aria-checked')).toBe('false')

			// Trigger space key
			await label.trigger('keydown.space')
			expect(model.value).toBe(true)
		})

		it('supports array model for multi-item selection', async () => {
			const model = ref<string[]>(['item-1'])
			const wrapper = mount(KCheckbox, {
				props: {
					model: model.value,
					checkboxValue: 'item-2',
					isDisabled: false,
					label: 'Item 2',
					'onUpdate:model': (val: any) => { model.value = val }
				},
				global: {
					stubs: {
						KIcon: { template: '<span class="k-icon-stub"></span>' }
					}
				}
			})

			const label = wrapper.find('label.modern-checkbox')
			expect(label.attributes('aria-checked')).toBe('false')

			await label.trigger('keydown.space')
			expect(model.value).toEqual(['item-1', 'item-2'])
		})

		it('emits blur event when element loses focus', async () => {
			const wrapper = mount(KCheckbox, {
				props: {
					model: false,
					label: 'Accept'
				},
				global: {
					stubs: {
						KIcon: { template: '<span class="k-icon-stub"></span>' }
					}
				}
			})

			const label = wrapper.find('label.modern-checkbox')
			await label.trigger('blur')
			expect(wrapper.emitted('blur')).toHaveLength(1)
		})
	})

	describe('KRadiobox', () => {
		it('supports WAI-ARIA attributes and space selection', async () => {
			const model = ref('optionA')
			const wrapper = mount(KRadiobox, {
				props: {
					model: model.value,
					value: 'optionB',
					disabled: false,
					label: 'Option B',
					'onUpdate:model': (val: any) => { model.value = val }
				},
				global: {
					stubs: {
						KIcon: { template: '<span class="k-icon-stub"></span>' }
					}
				}
			})

			const label = wrapper.find('label.modern-radiobox')
			expect(label.attributes('role')).toBe('radio')
			expect(label.attributes('aria-checked')).toBe('false')

			await label.trigger('keydown.space')
			expect(model.value).toBe('optionB')
		})
	})

	describe('KTextbox', () => {
		it('renders clear button with localized aria-label', async () => {
			const clearFn = vi.fn()
			const wrapper = mount(KTextbox, {
				props: {
					text: 'Sample input',
					showClear: true,
					clear: clearFn,
					placeholder: 'Type here...',
					type: 'text'
				},
				global: {
					stubs: {
						KIcon: { template: '<span class="k-icon-stub"></span>' }
					}
				}
			})

			const clearBtn = wrapper.find('.clear-button')
			expect(clearBtn.exists()).toBe(true)
			expect(clearBtn.attributes('aria-label')).toBe('Clear input')

			await clearBtn.trigger('click')
			expect(clearFn).toHaveBeenCalledTimes(1)
		})

		it('renders inline KLoader inside .KTextbox when loading is true and omits it when false', async () => {
			const wrapper = mount(KTextbox, {
				props: {
					text: 'admin',
					showClear: true,
					clear: vi.fn(),
					placeholder: 'Username',
					type: 'text',
					loading: true
				},
				global: {
					stubs: {
						KIcon: { template: '<span class="k-icon-stub"></span>' }
					}
				}
			})

			const textbox = wrapper.find('.KTextbox.modern-textbox')
			expect(textbox.classes()).toContain('is-loading')
			expect(wrapper.find('input').attributes('aria-busy')).toBe('true')
			expect(textbox.find('.KLoader.is-loading').exists()).toBe(true)
			expect(textbox.find('.clear-button').exists()).toBe(true)

			await wrapper.setProps({ loading: false })
			expect(textbox.classes()).not.toContain('is-loading')
			expect(wrapper.find('input').attributes('aria-busy')).toBeUndefined()
			expect(textbox.find('.KLoader').exists()).toBe(false)
		})
	})

	describe('KBulkActions', () => {
		it('renders action buttons and triggers action handler', async () => {
			const doAction = vi.fn()
			const dp = new CFlatClientDataProvider()

			const wrapper = mount(KBulkActions, {
				props: {
					bulkActions: [
						{ label: 'Bulk Edit', action: vi.fn() },
						{ label: 'Bulk Delete', action: vi.fn() }
					],
					selectedRows: [{ id: 1 }],
					selectAll: false,
					dp,
					doAction
				},
				global: {
					stubs: {
						KButton: {
							props: ['type', 'iconOnly'],
							template: '<button class="k-btn-stub" @click="$emit(\'click\')"><slot /></button>'
						},
						KTooltip: { template: '<div><slot /></div>' },
						KIcon: { template: '<span></span>' },
						KCombobox: { template: '<div></div>' }
					}
				}
			})

			const buttons = wrapper.findAll('.k-btn-stub')
			expect(buttons.length).toBe(2)

			console.log('BULK ACTIONS HTML:\n', wrapper.html())

			await buttons[0].trigger('click')
			expect(doAction).toHaveBeenCalledWith(expect.objectContaining({ label: 'Bulk Edit' }))
		})

		it('renders exact showcase bulk actions in modern preset with real components', async () => {
			const KBulkActionsModern = (await import('#preset-modern/components/KBulkActions/KBulkActions.vue')).default
			const KButtonGlobal = (await import('#toolkit/components/KButton/KButton.global.vue')).default
			const KIconGlobal = (await import('#toolkit/components/KIcon/KIcon.global.vue')).default
			const { CFlatClientDataProvider } = await import('@katlux/providers')

			const showcaseBulkActions = [
				{
					label: 'Delete Selected',
					icon: 'trash',
					type: 'danger',
					iconOnly: true,
					visible: (rows: any[]) => rows.every(r => r.id % 2 === 0),
					action: vi.fn()
				},
				{
					label: 'Edit Selected',
					icon: 'edit',
					type: 'primary',
					iconOnly: true,
					action: vi.fn()
				},
				{
					label: 'More Actions',
					icon: 'more-vertical',
					type: 'default',
					iconOnly: true,
					action: vi.fn()
				}
			]

			const wrapper = mount(KBulkActionsModern, {
				props: {
					bulkActions: showcaseBulkActions.slice(1) as any, // 2 items: Edit Selected, More Actions
					selectedRows: [{ id: 1, name: 'Odd Record' }],
					selectAll: false,
					dp: new CFlatClientDataProvider(),
					doAction: vi.fn()
				},
				global: {
					components: {
						KButton: KButtonGlobal,
						KIcon: KIconGlobal
					},
					stubs: {
						KTooltip: {
							props: ['text'],
							template: '<div class="k-tooltip-wrapper"><slot /></div>'
						},
						KCombobox: { template: '<div></div>' }
					}
				}
			})

			console.log('MODERN BULK ACTIONS REAL HTML:\n', wrapper.html())
		})
	})

	describe('KSlider', () => {
		it('clamps and emits updated numeric values on input change', async () => {
			const wrapper = mount(KSlider, {
				props: {
					label: 'Volume',
					rangeMin: 0,
					rangeMax: 100,
					rangeStep: 5,
					isDisabled: false,
					currentValue: 40,
					valuePercent: 40
				}
			})

			const input = wrapper.find('input.slider-input')
			expect((input.element as HTMLInputElement).value).toBe('40')

			await input.setValue('75')
			await input.setValue('150')

			expect(wrapper.emitted('update:value')).toEqual([[75], [100]])
		})
	})

	describe('KRangeSlider', () => {
		it('validates and emits min and max range updates without crossing', async () => {
			const wrapper = mount(KRangeSlider, {
				props: {
					label: 'Price Range',
					rangeMin: 0,
					rangeMax: 100,
					rangeStep: 1,
					isDisabled: false,
					currentMinValue: 20,
					currentMaxValue: 80,
					minPercent: 20,
					maxPercent: 80
				}
			})

			const minInput = wrapper.find('input.slider-min')
			const maxInput = wrapper.find('input.slider-max')

			await minInput.setValue('30')
			await minInput.setValue('90') // ignored because > currentMaxValue
			await maxInput.setValue('65')
			await maxInput.setValue('10') // ignored because < currentMinValue

			expect(wrapper.emitted('update:minValue')).toEqual([[30]])
			expect(wrapper.emitted('update:maxValue')).toEqual([[65]])
		})
	})

	describe('KMaskTextbox', () => {
		it('forwards masked value updates and clear events from KTextbox', async () => {
			const wrapper = mount(KMaskTextbox, {
				props: {
					label: 'Phone',
					maskedValue: '(555) ',
					placeholder: '(000) 000-0000',
					showClear: true,
					mask: '(000) 000-0000'
				},
				global: {
					stubs: {
						KTextbox: {
							props: ['modelValue', 'clear'],
							template: '<div class="k-textbox-stub"><input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" /><button class="clear-btn" @click="clear()">Clear</button></div>'
						}
					}
				}
			})

			await wrapper.find('input').setValue('(555) 123-4567')
			await wrapper.find('button.clear-btn').trigger('click')

			expect(wrapper.emitted('update:maskedValue')).toEqual([['(555) 123-4567']])
			expect(wrapper.emitted('clear')).toHaveLength(1)
		})
	})
})
