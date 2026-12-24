import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref, defineComponent } from 'vue'
import { useKDatePickerLogic } from '#toolkit/components/KDatePicker/KDatePicker.logic'
import KDatePicker from '#toolkit/components/KDatePicker/KDatePicker.global.vue'
import KDatePickerDefault from '#toolkit/presets/default/components/KDatePicker/KDatePicker.vue'
import KMaskTextbox from '#toolkit/components/KMaskTextbox/KMaskTextbox.global.vue'
import KDropdown from '#toolkit/components/KDropdown/KDropdown.global.vue'
import KCalendar from '#toolkit/components/KCalendar/KCalendar.global.vue'
import KCalendarMonth from '#toolkit/components/KCalendar/KCalendarMonth.global.vue'
import KIcon from '#toolkit/components/KIcon/KIcon.global.vue'
import KPanel from '#toolkit/components/KPanel/KPanel.global.vue'
import type { IDefinedDay, IMarkedDay } from '@katlux/toolkit/types'

const globalComponents = { KDatePicker, KMaskTextbox, KDropdown, KCalendar, KCalendarMonth, KIcon, KPanel }

describe('KDatePicker', () => {
	describe('Min/Max Forwarding and Input Guards', () => {
		it('forwards min and max props to KCalendar and KCalendarMonth in the default preset', async () => {
			const minDate = '2026-06-05'
			const maxDate = new Date(2026, 5, 25)
			const definedDays: IDefinedDay[] = [
				{ date: '2026-06-12', dayStyle: { isDisabled: true } },
			]

			const wrapper = mount(KDatePicker, {
				props: {
					format: 'YYYY-MM-DD',
					modelValue: '2026-06-15',
					min: minDate,
					max: maxDate,
					definedDays,
					isOpen: true,
				},
				global: {
					components: globalComponents,
					stubs: { Teleport: { template: '<div><slot /></div>' } },
				},
			})

			await nextTick()
			await nextTick()
			await nextTick()

			const calendar = wrapper.findComponent(KCalendar)
			expect(calendar.exists()).toBe(true)
			expect(calendar.props('min')).toBe(minDate)
			expect(calendar.props('max')).toEqual(maxDate)

			const monthComp = wrapper.findComponent(KCalendarMonth)
			expect(monthComp.exists()).toBe(true)
			expect(monthComp.props('min')).toBe(minDate)
			expect(monthComp.props('max')).toEqual(maxDate)

			// Out-of-bounds and disabled days are marked disabled in calendar UI and ignore clicks
			const beforeMin = monthComp.find('.day[data-day="4"]')
			const atMin = monthComp.find('.day[data-day="5"]')
			const disabledDefined = monthComp.find('.day[data-day="12"]')
			const atMax = monthComp.find('.day[data-day="25"]')
			const afterMax = monthComp.find('.day[data-day="26"]')

			expect(beforeMin.attributes('aria-disabled')).toBe('true')
			expect(disabledDefined.attributes('aria-disabled')).toBe('true')
			expect(afterMax.attributes('aria-disabled')).toBe('true')
			expect(atMin.attributes('aria-disabled')).toBeUndefined()
			expect(atMax.attributes('aria-disabled')).toBeUndefined()

			await beforeMin.trigger('click')
			await disabledDefined.trigger('click')
			await afterMax.trigger('click')
			expect(wrapper.emitted('update:modelValue')).toBeUndefined()

			// Inclusive min boundary is selectable
			await atMin.trigger('click')
			await nextTick()
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([new Date(2026, 5, 5)])

			wrapper.unmount()
		})

		it('rejects out-of-bounds and disabled typed single dates while accepting inclusive bounds and enabled dates', async () => {
			const definedDays: IDefinedDay[] = [
				{ date: '2026-06-12', dayStyle: { isDisabled: true } },
				{ date: '2026-06-14', dayStyle: { isBold: true, isDisabled: false } },
			]
			const markedDays: IMarkedDay[] = [
				{ date: '2026-06-18', dayStyle: { isDisabled: true }, label: 'Maintenance' },
			]

			const logic = useKDatePickerLogic({
				format: 'YYYY-MM-DD',
				min: '2026-06-05',
				max: new Date(2026, 5, 25),
				definedDays,
				markedDays,
			})

			// Rejected: before min
			logic.maskedModel.value = '2026-06-04'
			await nextTick()
			expect(logic._date.value).toBe('')

			// Rejected: after max
			logic.maskedModel.value = '2026-06-26'
			await nextTick()
			expect(logic._date.value).toBe('')

			// Rejected: disabled via definedDays
			logic.maskedModel.value = '2026-06-12'
			await nextTick()
			expect(logic._date.value).toBe('')

			// Rejected: disabled via markedDays
			logic.maskedModel.value = '2026-06-18'
			await nextTick()
			expect(logic._date.value).toBe('')

			// Accepted: inclusive min boundary
			logic.maskedModel.value = '2026-06-05'
			await nextTick()
			expect(logic._date.value).toEqual(new Date(2026, 5, 5))

			// Accepted: inclusive max boundary
			logic.maskedModel.value = '2026-06-25'
			await nextTick()
			expect(logic._date.value).toEqual(new Date(2026, 5, 25))

			// Accepted: styled non-disabled definedDay
			logic.maskedModel.value = '2026-06-14'
			await nextTick()
			expect(logic._date.value).toEqual(new Date(2026, 5, 14))
		})

		it('rejects out-of-bounds and disabled typed dates in date-only mode and range mode', async () => {
			const singleDateOnly = useKDatePickerLogic({
				format: 'DD/MM/YYYY',
				valueMode: 'date-only',
				min: '2026-06-05',
				max: '2026-06-25',
				definedDays: [{ date: '12/06/2026', dayStyle: { isDisabled: true } }],
			})

			singleDateOnly.maskedModel.value = '04/06/2026'
			await nextTick()
			expect(singleDateOnly._date.value).toBe('')

			singleDateOnly.maskedModel.value = '12/06/2026'
			await nextTick()
			expect(singleDateOnly._date.value).toBe('')

			singleDateOnly.maskedModel.value = '25/06/2026'
			await nextTick()
			expect(singleDateOnly._date.value).toBe('2026-06-25')

			const rangeDateOnly = useKDatePickerLogic({
				format: 'YYYY-MM-DD',
				valueMode: 'date-only',
				range: true,
				min: '2026-06-05',
				max: '2026-06-25',
				definedDays: [{ date: '2026-06-12', dayStyle: { isDisabled: true } }],
			})

			// Rejected: start before min
			rangeDateOnly.maskedModel.value = '2026-06-01 - 2026-06-15'
			await nextTick()
			expect(rangeDateOnly._date.value).toEqual([])

			// Rejected: end after max
			rangeDateOnly.maskedModel.value = '2026-06-15 - 2026-06-28'
			await nextTick()
			expect(rangeDateOnly._date.value).toEqual([])

			// Rejected: endpoint disabled in definedDays
			rangeDateOnly.maskedModel.value = '2026-06-12 - 2026-06-20'
			await nextTick()
			expect(rangeDateOnly._date.value).toEqual([])

			// Accepted: both endpoints at inclusive bounds
			rangeDateOnly.maskedModel.value = '2026-06-25 - 2026-06-05'
			await nextTick()
			expect(rangeDateOnly._date.value).toEqual(['2026-06-05', '2026-06-25'])
		})

		it('rejects disabled and out-of-bounds dates in programmatic dateSelected and recurring definedDays', () => {
			// Weekend recurring rule in June 2026 (June 6 & 7 are Sat/Sun)
			const weekendDisabled: IDefinedDay[] = [
				{
					date: {
						startDate: '2026-06-01',
						endDate: '2026-06-30',
						recurringRules: [{ unit: 'month', daysOfWeek: ['Sat', 'Sun'] }],
					},
					dayStyle: { isDisabled: true },
				},
			]

			const logic = useKDatePickerLogic({
				format: 'YYYY-MM-DD',
				min: new Date(2026, 5, 5, 15, 30), // time-of-day normalized to day start
				max: new Date(2026, 5, 25),
				definedDays: weekendDisabled,
			})

			logic.calendarShow.value = true

			// Out-of-bounds calls do not update or close
			logic.dateSelected(new Date(2026, 5, 4))
			logic.dateSelected(new Date(2026, 5, 26))
			// Disabled recurring weekend (2026-06-06 Saturday)
			logic.dateSelected(new Date(2026, 5, 6))

			expect(logic._date.value).toBe('')
			expect(logic.maskedModel.value).toBe('')
			expect(logic.calendarShow.value).toBe(true)

			// Inclusive min date with non-zero time on min bound (2026-06-05 Friday)
			logic.dateSelected(new Date(2026, 5, 5))
			expect(logic._date.value).toEqual(new Date(2026, 5, 5))
			expect(logic.maskedModel.value).toBe('2026-06-05')
			expect(logic.calendarShow.value).toBe(false)
		})

		it('guards applyQuickPreset against min/max bounds and disabled definedDays', async () => {
			const now = new Date()
			const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
			const yesterday = new Date(today)
			yesterday.setDate(yesterday.getDate() - 1)
			const twoDaysAgo = new Date(today)
			twoDaysAgo.setDate(twoDaysAgo.getDate() - 2)

			// Min = yesterday, Max = today -> 'today' & 'yesterday' allowed, 'last7Days' / 'last30Days' / 'thisMonth' (if start < min) blocked
			const boundedLogic = useKDatePickerLogic({
				format: 'YYYY-MM-DD',
				range: true,
				min: yesterday,
				max: today,
			})
			boundedLogic.calendarShow.value = true

			boundedLogic.applyQuickPreset('last7Days')
			expect(boundedLogic._date.value).toEqual([])
			expect(boundedLogic.calendarShow.value).toBe(true)

			boundedLogic.applyQuickPreset('last30Days')
			expect(boundedLogic._date.value).toEqual([])
			expect(boundedLogic.calendarShow.value).toBe(true)

			boundedLogic.applyQuickPreset('today')
			expect(boundedLogic._date.value).toEqual([today, today])
			expect(boundedLogic.calendarShow.value).toBe(false)

			// Disabled yesterday via definedDays blocks 'yesterday' preset, while 'today' still works
			const disabledYesterdayLogic = useKDatePickerLogic({
				format: 'YYYY-MM-DD',
				range: true,
				definedDays: [{ date: yesterday, dayStyle: { isDisabled: true } }],
			})
			disabledYesterdayLogic.calendarShow.value = true
			disabledYesterdayLogic.applyQuickPreset('yesterday')
			expect(disabledYesterdayLogic._date.value).toEqual([])
			expect(disabledYesterdayLogic.calendarShow.value).toBe(true)

			// Max = twoDaysAgo blocks even 'today' and 'yesterday'
			const pastMaxLogic = useKDatePickerLogic({
				format: 'YYYY-MM-DD',
				range: true,
				max: twoDaysAgo,
			})
			pastMaxLogic.applyQuickPreset('today')
			pastMaxLogic.applyQuickPreset('yesterday')
			expect(pastMaxLogic._date.value).toEqual([])

			// Mounted component: typing disabled date does not emit update:modelValue, valid date emits once
			const model = ref<string | Date>('2026-06-15')
			const emitted: unknown[] = []
			const Host = defineComponent({
				components: globalComponents,
				setup() {
					const onUpdate = (val: unknown) => {
						emitted.push(val)
						model.value = val as string | Date
					}
					return { model, onUpdate }
				},
				template: `<KDatePicker format="YYYY-MM-DD" min="2026-06-05" max="2026-06-25" :modelValue="model" @update:modelValue="onUpdate" />`,
			})
			const wrapper = mount(Host, {
				global: { components: globalComponents },
			})
			await nextTick()

			const presetComp = wrapper.findComponent(KDatePickerDefault)
			presetComp.vm.$emit('update:maskedModel', '2026-06-01')
			await nextTick()
			await nextTick()
			expect(emitted).toHaveLength(0)

			presetComp.vm.$emit('update:maskedModel', '2026-06-20')
			await nextTick()
			await nextTick()
			expect(emitted).toEqual([new Date(2026, 5, 20)])

			wrapper.unmount()
		})

		it('normalizes custom-formatted min and max strings so KCalendarMonth visually disables out-of-range days', async () => {
			const wrapper = mount(KDatePicker, {
				props: {
					format: 'DD-MM-YYYY',
					modelValue: '15-06-2026',
					min: '05-06-2026',
					max: '25-06-2026',
					isOpen: true,
				},
				global: {
					components: globalComponents,
					stubs: { Teleport: { template: '<div><slot /></div>' } },
				},
			})

			await nextTick()
			await nextTick()
			await nextTick()

			const monthComp = wrapper.findComponent(KCalendarMonth)
			expect(monthComp.exists()).toBe(true)
			expect(monthComp.props('min')).toEqual(new Date(2026, 5, 5))
			expect(monthComp.props('max')).toEqual(new Date(2026, 5, 25))

			const beforeMin = monthComp.find('.day[data-day="4"]')
			const atMin = monthComp.find('.day[data-day="5"]')
			const afterMax = monthComp.find('.day[data-day="26"]')

			expect(beforeMin.attributes('aria-disabled')).toBe('true')
			expect(afterMax.attributes('aria-disabled')).toBe('true')
			expect(atMin.attributes('aria-disabled')).toBeUndefined()

			await beforeMin.trigger('click')
			await afterMax.trigger('click')
			expect(wrapper.emitted('update:modelValue')).toBeUndefined()

			wrapper.unmount()
		})

		it('emits empty update only once when clicking clear button in uncontrolled single and range modes', async () => {
			// Single mode
			const singleWrapper = mount(KDatePicker, {
				props: {
					format: 'YYYY-MM-DD',
					showClear: true,
				},
				global: {
					components: globalComponents,
					stubs: { Teleport: { template: '<div><slot /></div>' } },
				},
			})
			await nextTick()

			const singlePreset = singleWrapper.findComponent(KDatePickerDefault)
			singlePreset.vm.$emit('update:maskedModel', '2026-06-15')
			await nextTick()
			await nextTick()
			expect(singleWrapper.emitted('update:modelValue')).toHaveLength(1)

			singlePreset.props('onClear')?.()
			await nextTick()
			await nextTick()
			const singleEmits = singleWrapper.emitted('update:modelValue') || []
			expect(singleEmits).toHaveLength(2)
			expect(singleEmits[1]).toEqual([''])
			singleWrapper.unmount()

			// Range mode
			const rangeWrapper = mount(KDatePicker, {
				props: {
					format: 'YYYY-MM-DD',
					range: true,
					showClear: true,
				},
				global: {
					components: globalComponents,
					stubs: { Teleport: { template: '<div><slot /></div>' } },
				},
			})
			await nextTick()

			const rangePreset = rangeWrapper.findComponent(KDatePickerDefault)
			rangePreset.vm.$emit('update:maskedModel', '2026-06-10 - 2026-06-20')
			await nextTick()
			await nextTick()
			expect(rangeWrapper.emitted('update:modelValue')).toHaveLength(1)

			rangePreset.props('onClear')?.()
			await nextTick()
			await nextTick()
			const rangeEmits = rangeWrapper.emitted('update:modelValue') || []
			expect(rangeEmits).toHaveLength(2)
			expect(rangeEmits[1]).toEqual([[]])
			rangeWrapper.unmount()
		})
	})
})
