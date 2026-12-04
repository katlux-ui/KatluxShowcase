import { describe, it, expect, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useKDatePickerLogic } from '#toolkit/components/KDatePicker/KDatePicker.logic'
import KDatePicker from '#toolkit/components/KDatePicker/KDatePicker.global.vue'

describe('KDatePicker Edge Case & Boundary Tests (DEBT-005)', () => {
	it('handles leap year dates (Feb 29) correctly in leap years', async () => {
		const props = {
			format: 'YYYY-MM-DD',
			definedDays: [],
			markedDays: [],
		}
		const { maskedModel, _date, dateSelected } = useKDatePickerLogic(props)

		// 2024 is a leap year
		const leapDay = new Date(2024, 1, 29) // Feb 29 2024
		dateSelected(leapDay)
		expect(maskedModel.value).toBe('2024-02-29')

		// Typed input for leap year
		maskedModel.value = '2028-02-29'
		await new Promise(r => setTimeout(r, 10))

		expect(_date.value).toBeInstanceOf(Date)
		const parsed = _date.value as Date
		expect(parsed.getFullYear()).toBe(2028)
		expect(parsed.getMonth()).toBe(1) // February (0-indexed)
		expect(parsed.getDate()).toBe(29)
	})

	it('handles year transitions across December 31 and January 1', async () => {
		const props = {
			format: 'YYYY-MM-DD',
			definedDays: [],
			markedDays: [],
		}
		const { maskedModel, dateSelected, _date } = useKDatePickerLogic(props)

		// End of year
		const newYearsEve = new Date(2026, 11, 31) // Dec 31 2026
		dateSelected(newYearsEve)
		expect(maskedModel.value).toBe('2026-12-31')

		// New year day typed
		maskedModel.value = '2027-01-01'
		await new Promise(r => setTimeout(r, 10))

		expect(_date.value).toBeInstanceOf(Date)
		const parsed = _date.value as Date
		expect(parsed.getFullYear()).toBe(2027)
		expect(parsed.getMonth()).toBe(0) // January
		expect(parsed.getDate()).toBe(1)
	})

	it('handles month boundaries for 30-day and 31-day months', async () => {
		const props = {
			format: 'DD/MM/YYYY',
			definedDays: [],
			markedDays: [],
		}
		const { maskedModel, _date, dateSelected } = useKDatePickerLogic(props)

		// April 30 (30-day month)
		dateSelected(new Date(2026, 3, 30))
		expect(maskedModel.value).toBe('30/04/2026')

		// May 31 (31-day month)
		maskedModel.value = '31/05/2026'
		await new Promise(r => setTimeout(r, 10))

		expect(_date.value).toBeInstanceOf(Date)
		const parsed = _date.value as Date
		expect(parsed.getMonth()).toBe(4) // May
		expect(parsed.getDate()).toBe(31)
	})

	it('supports multiple date format string permutations', () => {
		const testDate = new Date(2026, 8, 12) // September 12, 2026

		const formats = [
			{ format: 'DD-MM-YYYY', expected: '12-09-2026' },
			{ format: 'YYYY/MM/DD', expected: '2026/09/12' },
			{ format: 'MM.DD.YYYY', expected: '09.12.2026' },
			{ format: 'YYYY-MM-DD', expected: '2026-09-12' },
		]

		for (const { format, expected } of formats) {
			const { maskedModel, dateSelected } = useKDatePickerLogic({
				format,
				definedDays: [],
				markedDays: [],
			})
			dateSelected(testDate)
			expect(maskedModel.value).toBe(expected)
		}
	})

	it('handles clearing and empty states gracefully', async () => {
		const props = {
			format: 'YYYY-MM-DD',
			definedDays: [],
			markedDays: [],
		}
		const { maskedModel, _date, dateSelected } = useKDatePickerLogic(props)

		dateSelected(new Date(2026, 5, 15))
		expect(maskedModel.value).toBe('2026-06-15')
		await new Promise(r => setTimeout(r, 20))

		// Clear input
		maskedModel.value = ''
		await new Promise(r => setTimeout(r, 20))

		expect(_date.value).toBe('')
	})

	describe('Keyboard Interaction', () => {
		it('focuses inner masked input, enforces mask maxlength, and forwards Backspace, Arrow, Home/End, Enter, and Escape keydowns', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KDatePicker, {
				attachTo: document.body,
				props: {
					format: 'YYYY-MM-DD',
					modelValue: '2026-06-15'
				},
				attrs: {
					onKeydown
				}
			})

			const input = wrapper.find('input')
			expect(input.attributes('maxlength')).toBe('10')
			;(input.element as HTMLInputElement).focus()
			expect(document.activeElement).toBe(input.element)

			const keys = ['Backspace', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', 'Escape']
			for (const key of keys) {
				await input.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(keys.length)
			expect(onKeydown.mock.calls.map(c => c[0].key)).toEqual(keys)
			expect(onKeydown.mock.calls[0][0].target).toBe(input.element)

			wrapper.unmount()
		})

		it('navigates calendar days with Arrow keys and selects dates with Enter and Space inside the open dropdown', async () => {
			const wrapper = mount(KDatePicker, {
				attachTo: document.body,
				props: {
					format: 'YYYY-MM-DD',
					modelValue: '2026-06-15'
				}
			})

			await wrapper.find('.KMaskTextbox').trigger('click')
			await nextTick()
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:isOpen')?.at(-1)).toEqual([true])
			const day15 = document.body.querySelector('.KCalendarMonth .day[data-day="15"]') as HTMLElement
			expect(day15).not.toBeNull()

			day15.focus()
			expect(document.activeElement).toBe(day15)

			day15.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
			await nextTick()
			const day16 = document.body.querySelector('.KCalendarMonth .day[data-day="16"]') as HTMLElement
			expect(document.activeElement).toBe(day16)

			day16.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
			await nextTick()
			const day23 = document.body.querySelector('.KCalendarMonth .day[data-day="23"]') as HTMLElement
			expect(document.activeElement).toBe(day23)

			day23.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([new Date(2026, 5, 23)])
			expect((wrapper.find('input').element as HTMLInputElement).value).toBe('2026-06-23')
			expect(wrapper.emitted('update:isOpen')?.at(-1)).toEqual([false])

			// Re-open dropdown and select via ArrowLeft + Space
			await wrapper.find('.KMaskTextbox').trigger('click')
			await nextTick()
			await nextTick()
			await nextTick()

			const reopenedDay23 = document.body.querySelector('.KCalendarMonth .day[data-day="23"]') as HTMLElement
			reopenedDay23.focus()
			reopenedDay23.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
			await nextTick()
			const day22 = document.body.querySelector('.KCalendarMonth .day[data-day="22"]') as HTMLElement
			expect(document.activeElement).toBe(day22)

			day22.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([new Date(2026, 5, 22)])
			expect((wrapper.find('input').element as HTMLInputElement).value).toBe('2026-06-22')
			expect(wrapper.emitted('update:isOpen')?.at(-1)).toEqual([false])

			wrapper.unmount()
		})

		it('closes open calendar dropdown on Escape without changing selected value', async () => {
			const wrapper = mount(KDatePicker, {
				attachTo: document.body,
				props: {
					format: 'YYYY-MM-DD',
					modelValue: '2026-06-15',
					isOpen: true
				}
			})

			await nextTick()
			await nextTick()
			await nextTick()

			expect(document.body.querySelector('.KCalendarMonth')).not.toBeNull()

			window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:isOpen')?.at(-1)).toEqual([false])
			expect(document.body.querySelector('.KCalendarMonth')).toBeNull()
			expect((wrapper.find('input').element as HTMLInputElement).value).toBe('2026-06-15')

			wrapper.unmount()
		})

		it('supports keyboard range selection and focusable quick-preset buttons', async () => {
			const wrapper = mount(KDatePicker, {
				attachTo: document.body,
				props: {
					range: true,
					format: 'YYYY-MM-DD',
					isOpen: true
				}
			})

			await nextTick()
			await nextTick()
			await nextTick()

			const presetBtn = document.body.querySelector('.k-datepicker-preset-btn') as HTMLButtonElement
			expect(presetBtn).not.toBeNull()
			expect(presetBtn.type).toBe('button')
			presetBtn.focus()
			expect(document.activeElement).toBe(presetBtn)

			const now = new Date()
			const y = now.getFullYear()
			const m = now.getMonth()
			const day10 = document.body.querySelector('.KCalendarMonth .day[data-day="10"]') as HTMLElement
			day10.focus()
			day10.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
			await nextTick()

			// Still open after first range endpoint
			expect(document.body.querySelector('.KCalendarMonth')).not.toBeNull()

			day10.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
			await nextTick()
			const day11 = document.body.querySelector('.KCalendarMonth .day[data-day="11"]') as HTMLElement
			expect(document.activeElement).toBe(day11)

			day11.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
				[new Date(y, m, 10), new Date(y, m, 11)]
			])
			expect(wrapper.emitted('update:isOpen')?.at(-1)).toEqual([false])

			wrapper.unmount()
		})
	})
})
