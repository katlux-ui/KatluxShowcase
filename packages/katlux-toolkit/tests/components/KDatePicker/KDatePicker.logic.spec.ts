import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, reactive, ref } from 'vue'
import { useKDatePickerLogic, parseDateValue, areDateValuesEqual } from '#toolkit/components/KDatePicker/KDatePicker.logic'
import KDatePicker from '#toolkit/components/KDatePicker/KDatePicker.global.vue'
import KDatePickerDefault from '#toolkit/presets/default/components/KDatePicker/KDatePicker.vue'
import KMaskTextbox from '#toolkit/components/KMaskTextbox/KMaskTextbox.global.vue'
import KDropdown from '#toolkit/components/KDropdown/KDropdown.global.vue'
import KCalendar from '#toolkit/components/KCalendar/KCalendar.global.vue'
import KCalendarMonth from '#toolkit/components/KCalendar/KCalendarMonth.global.vue'
import KIcon from '#toolkit/components/KIcon/KIcon.global.vue'
import KPanel from '#toolkit/components/KPanel/KPanel.global.vue'

describe('useKDatePickerLogic Unit Tests & Edge Cases', () => {
	it('formats selected date according to specified format string', () => {
		const props = {
			format: 'DD/MM/YYYY',
			definedDays: [],
			markedDays: [],
		}

		const { dateSelected, maskedModel, calendarShow } = useKDatePickerLogic(props)

		const sampleDate = new Date(2026, 7, 19) // 19th Aug 2026
		dateSelected(sampleDate)

		expect(maskedModel.value).toBe('19/08/2026')
		expect(calendarShow.value).toBe(false)
	})

	it('toggles calendar popup when textbox is clicked', () => {
		const props = {
			format: 'YYYY-MM-DD',
			definedDays: [],
			markedDays: [],
		}

		const { calendarShow, textboxClicked } = useKDatePickerLogic(props)

		expect(calendarShow.value).toBe(false)
		textboxClicked()
		expect(calendarShow.value).toBe(true)
	})

	it('edge case: parses typed input in maskedModel and updates _date on complete valid date', async () => {
		const props = {
			format: 'MM-DD-YYYY',
			definedDays: [],
			markedDays: [],
		}

		const { maskedModel, _date } = useKDatePickerLogic(props)

		// Type partial/invalid date first
		maskedModel.value = '12-'
		await new Promise(r => setTimeout(r, 10))
		expect(_date.value).toBe('')

		// Complete valid typed date
		maskedModel.value = '12-25-2026'
		await new Promise(r => setTimeout(r, 10))
		expect(_date.value).toBeInstanceOf(Date)
		expect((_date.value as Date).getFullYear()).toBe(2026)
	})

	describe('Range Selection Mode', () => {
		it('manages two-step range selection and formats maskedModel', () => {
			const props = {
				format: 'YYYY-MM-DD',
				range: true,
				definedDays: [],
				markedDays: [],
			}

			const { dateSelected, maskedModel, calendarShow, _date, effectiveMask } = useKDatePickerLogic(props)

			expect(effectiveMask.value).toBe('YYYY-MM-DD - YYYY-MM-DD')

			// 1st click: selects start date, leaves popup open
			const d1 = new Date(2026, 5, 10) // 2026-06-10
			dateSelected(d1)

			expect(calendarShow.value).toBe(true)
			expect(Array.isArray(_date.value)).toBe(true)
			const firstSelection = _date.value as [Date, Date | null]
			expect(firstSelection[0].getTime()).toBe(d1.getTime())
			expect(firstSelection[1]).toBe(null)
			expect(maskedModel.value).toBe('2026-06-10 - ')

			// 2nd click: selects end date, closes popup
			const d2 = new Date(2026, 5, 20) // 2026-06-20
			dateSelected(d2)

			expect(calendarShow.value).toBe(false)
			expect(Array.isArray(_date.value)).toBe(true)
			const completedSelection = _date.value as [Date, Date]
			expect(completedSelection[0].getTime()).toBe(d1.getTime())
			expect(completedSelection[1].getTime()).toBe(d2.getTime())
			expect(maskedModel.value).toBe('2026-06-10 - 2026-06-20')
		})

		it('automatically swaps dates if 2nd clicked date is before 1st clicked date', () => {
			const props = {
				format: 'YYYY-MM-DD',
				range: true,
				definedDays: [],
				markedDays: [],
			}

			const { dateSelected, maskedModel, _date } = useKDatePickerLogic(props)

			const laterDate = new Date(2026, 8, 25)
			const earlierDate = new Date(2026, 8, 10)

			// Click later date first, earlier date second
			dateSelected(laterDate)
			dateSelected(earlierDate)

			const swappedRange = _date.value as [Date, Date]
			expect(swappedRange[0].getTime()).toBe(earlierDate.getTime())
			expect(swappedRange[1].getTime()).toBe(laterDate.getTime())
			expect(maskedModel.value).toBe('2026-09-10 - 2026-09-25')
		})

		it('supports quick-select presets: Today, Yesterday, Last 7 Days, Last 30 Days, This Month', () => {
			const props = {
				format: 'YYYY-MM-DD',
				range: true,
				definedDays: [],
				markedDays: [],
			}

			const { applyQuickPreset, _date, calendarShow, quickPresets } = useKDatePickerLogic(props)

			expect(quickPresets.map(p => p.id)).toEqual([
				'today',
				'yesterday',
				'last7Days',
				'last30Days',
				'thisMonth',
			])

			const now = new Date()
			const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()

			// 1. Today
			applyQuickPreset('today')
			let presetRange = _date.value as [Date, Date]
			expect(presetRange[0].getTime()).toBe(todayMidnight)
			expect(presetRange[1].getTime()).toBe(todayMidnight)
			expect(calendarShow.value).toBe(false)

			// 2. Yesterday
			applyQuickPreset('yesterday')
			presetRange = _date.value as [Date, Date]
			const yesterdayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime()
			expect(presetRange[0].getTime()).toBe(yesterdayMidnight)
			expect(presetRange[1].getTime()).toBe(yesterdayMidnight)

			// 3. Last 7 Days
			applyQuickPreset('last7Days')
			presetRange = _date.value as [Date, Date]
			const last7Start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime()
			expect(presetRange[0].getTime()).toBe(last7Start)
			expect(presetRange[1].getTime()).toBe(todayMidnight)

			// 4. Last 30 Days
			applyQuickPreset('last30Days')
			presetRange = _date.value as [Date, Date]
			const last30Start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29).getTime()
			expect(presetRange[0].getTime()).toBe(last30Start)
			expect(presetRange[1].getTime()).toBe(todayMidnight)

			// 5. This Month
			applyQuickPreset('thisMonth')
			presetRange = _date.value as [Date, Date]
			const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
			const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).getTime()
			expect(presetRange[0].getTime()).toBe(monthStart)
			expect(presetRange[1].getTime()).toBe(monthEnd)
		})

		it('parses typed range string in maskedModel', async () => {
			const props = {
				format: 'YYYY-MM-DD',
				range: true,
				definedDays: [],
				markedDays: [],
			}

			const { maskedModel, _date } = useKDatePickerLogic(props)

			maskedModel.value = '2026-03-01 - 2026-03-15'
			await new Promise(r => setTimeout(r, 10))

			expect(Array.isArray(_date.value)).toBe(true)
			const parsedRange = _date.value as [Date, Date]
			expect(parsedRange[0].getFullYear()).toBe(2026)
			expect(parsedRange[0].getMonth()).toBe(2)
			expect(parsedRange[0].getDate()).toBe(1)
			expect(parsedRange[1].getDate()).toBe(15)
		})
	})

	describe('BUG-073: Timezone-Safe parseDateValue & Range Clear Emits', () => {
		it('parses full ISO timestamps with timezone offset without truncating to date prefix (UTC+3 positive & UTC-8 negative)', () => {
			const prevTz = process.env.TZ
			try {
				// Positive timezone: Europe/Istanbul (UTC+3)
				// 2026-03-08T21:00:00.000Z === 2026-03-09 00:00:00 TRT
				process.env.TZ = 'Europe/Istanbul'
				const istanbulDate = parseDateValue('2026-03-08T21:00:00.000Z')
				expect(istanbulDate).toBeInstanceOf(Date)
				expect(istanbulDate!.getFullYear()).toBe(2026)
				expect(istanbulDate!.getMonth()).toBe(2) // March
				expect(istanbulDate!.getDate()).toBe(9)
				expect(istanbulDate!.getHours()).toBe(0)

				// Complementary negative timezone: America/Los_Angeles (UTC-7 PDT / UTC-8 PST)
				// 2026-03-08T21:00:00.000Z === 2026-03-08 14:00 PDT
				process.env.TZ = 'America/Los_Angeles'
				const laDate = parseDateValue('2026-03-08T21:00:00.000Z')
				expect(laDate).toBeInstanceOf(Date)
				expect(laDate!.getFullYear()).toBe(2026)
				expect(laDate!.getMonth()).toBe(2)
				expect(laDate!.getDate()).toBe(8)
			} finally {
				process.env.TZ = prevTz
			}
		})

		it('parses pure YYYY-MM-DD date strings as local calendar midnight in both negative and positive timezones', () => {
			const prevTz = process.env.TZ
			try {
				for (const tz of ['America/Los_Angeles', 'Europe/Istanbul']) {
					process.env.TZ = tz
					const parsed = parseDateValue('2026-03-01')
					expect(parsed).toBeInstanceOf(Date)
					expect(parsed!.getFullYear()).toBe(2026)
					expect(parsed!.getMonth()).toBe(2) // March
					expect(parsed!.getDate()).toBe(1)
					expect(parsed!.getHours()).toBe(0)
				}
			} finally {
				process.env.TZ = prevTz
			}
		})

		it('treats YYYY-MM-DD string and equivalent local Date as equal via areDateValuesEqual', () => {
			const prevTz = process.env.TZ
			try {
				process.env.TZ = 'America/Los_Angeles'
				expect(areDateValuesEqual('2026-03-01', new Date(2026, 2, 1))).toBe(true)
				expect(areDateValuesEqual(['2026-03-01', '2026-03-15'], [new Date(2026, 2, 1), new Date(2026, 2, 15)])).toBe(true)
			} finally {
				process.env.TZ = prevTz
			}
		})

		it('emits update:modelValue and update:day with [] when clearing a range date picker by typing', async () => {
			const globalComponents = { KDatePicker, KMaskTextbox, KDropdown, KCalendar, KCalendarMonth, KIcon }
			const model = ref<any>([new Date(2026, 2, 1), new Date(2026, 2, 15)])
			const emittedUpdates: any[] = []

			const Host = defineComponent({
				components: globalComponents,
				setup() {
					const onUpdate = (val: any) => {
						emittedUpdates.push(val)
						model.value = val
					}
					return { model, onUpdate }
				},
				template: `<KDatePicker range format="YYYY-MM-DD" :modelValue="model" @update:modelValue="onUpdate" />`
			})

			const wrapper = mount(Host, {
				global: { components: globalComponents }
			})

			const input = wrapper.find('input')
			expect((input.element as HTMLInputElement).value).toBe('2026-03-01 - 2026-03-15')

			// User clears the input by typing empty string
			await input.setValue('')
			await nextTick()
			await nextTick()

			expect(emittedUpdates).toHaveLength(1)
			expect(emittedUpdates[0]).toEqual([])
			expect(model.value).toEqual([])
		})

		it('does not emit empty array when parent resets range modelValue to null, and does not emit on partial first click', async () => {
			const globalComponents = { KDatePicker, KMaskTextbox, KDropdown, KCalendar, KCalendarMonth, KIcon, KPanel }
			const model = ref<any>([new Date(2026, 2, 1), new Date(2026, 2, 15)])

			const wrapper = mount(KDatePicker, {
				props: {
					range: true,
					format: 'YYYY-MM-DD',
					modelValue: model.value,
					isOpen: true,
				},
				global: {
					components: globalComponents,
					stubs: { Teleport: { template: '<div><slot /></div>' } }
				}
			})

			// Parent clears modelValue externally to null
			await wrapper.setProps({ modelValue: null as any })
			await nextTick()
			await nextTick()
			expect(wrapper.emitted('update:modelValue')).toBeUndefined()

			// Partial first click in range mode should not emit
			const monthComp = wrapper.findComponent(KCalendarMonth)
			expect(monthComp.exists()).toBe(true)
			const day10 = monthComp.find('.day[data-day="10"]')
			expect(day10.exists()).toBe(true)
			await day10.trigger('click')
			await nextTick()
			expect(wrapper.emitted('update:modelValue')).toBeUndefined()

			// Completing second click in range mode emits the range tuple
			const day20 = monthComp.find('.day[data-day="20"]')
			expect(day20.exists()).toBe(true)
			await day20.trigger('click')
			await nextTick()
			const emitted = wrapper.emitted('update:modelValue')
			expect(emitted).toBeDefined()
			expect(emitted!).toHaveLength(1)
			expect(emitted![0][0]).toHaveLength(2)
			wrapper.unmount()
		})
	})

	describe('Formatted String Model in Default Date Mode', () => {
		it('highlights the selected day in KCalendar when modelValue is a non-ISO formatted string matching props.format', async () => {
			const globalComponents = { KDatePicker, KMaskTextbox, KDropdown, KCalendar, KCalendarMonth, KIcon, KPanel }
			const wrapper = mount(KDatePicker, {
				props: {
					format: 'DD-MM-YYYY',
					modelValue: '25-12-2026',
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

			expect((wrapper.find('input').element as HTMLInputElement).value).toBe('25-12-2026')
			const monthComp = wrapper.findComponent(KCalendarMonth)
			expect(monthComp.exists()).toBe(true)

			const selectedDays = monthComp.findAll('.day.selected')
			expect(selectedDays).toHaveLength(1)
			expect(selectedDays[0].attributes('data-day')).toBe('25')
			expect(monthComp.props('year')).toBe(2026)
			expect(monthComp.props('month')).toBe(12)

			wrapper.unmount()
		})

		it('does not highlight any day and clears internal state for invalid or mismatched formatted string models', async () => {
			const globalComponents = { KDatePicker, KMaskTextbox, KDropdown, KCalendar, KCalendarMonth, KIcon, KPanel }
			const wrapper = mount(KDatePicker, {
				props: {
					format: 'DD-MM-YYYY',
					modelValue: '31-02-2026',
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

			expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
			const monthComp = wrapper.findComponent(KCalendarMonth)
			expect(monthComp.exists()).toBe(true)
			expect(monthComp.findAll('.day.selected')).toHaveLength(0)

			wrapper.unmount()
		})

		it('compares typed input against formatted string model without spurious emits and emits on actual date change', async () => {
			const globalComponents = { KDatePicker, KMaskTextbox, KDropdown, KCalendar, KCalendarMonth, KIcon, KPanel }
			const model = ref<string | Date>('25-12-2026')
			const emittedUpdates: Array<string | Date> = []

			const Host = defineComponent({
				components: globalComponents,
				setup() {
					const onUpdate = (val: any) => {
						emittedUpdates.push(val)
						model.value = val
					}
					return { model, onUpdate }
				},
				template: `<KDatePicker format="DD-MM-YYYY" :modelValue="model" @update:modelValue="onUpdate" />`,
			})

			const wrapper = mount(Host, {
				global: { components: globalComponents },
			})
			await nextTick()

			const input = wrapper.find('input')
			expect((input.element as HTMLInputElement).value).toBe('25-12-2026')

			const presetComp = wrapper.findComponent(KDatePickerDefault)
			expect(presetComp.exists()).toBe(true)

			// Re-entering equivalent date string must not spuriously emit update:modelValue
			presetComp.vm.$emit('update:maskedModel', '25-12-202')
			await nextTick()
			presetComp.vm.$emit('update:maskedModel', '25-12-2026')
			await nextTick()
			await nextTick()
			expect(emittedUpdates).toHaveLength(0)

			// Typing a different valid formatted date emits the parsed Date once
			presetComp.vm.$emit('update:maskedModel', '26-12-2026')
			await nextTick()
			await nextTick()
			expect(emittedUpdates).toHaveLength(1)
			expect(emittedUpdates[0]).toEqual(new Date(2026, 11, 26))

			wrapper.unmount()
		})

		it('preserves parsed Date in _date when format changes dynamically after formatted string initialization', async () => {
			const props = reactive({
				format: 'DD-MM-YYYY',
				modelValue: '25-12-2026',
				definedDays: [],
				markedDays: [],
			})
			const logic = useKDatePickerLogic(props)
			expect(logic._date.value).toEqual(new Date(2026, 11, 25))
			expect(logic.maskedModel.value).toBe('25-12-2026')

			// Equivalent typed input does not replace _date reference spuriously
			const prevRef = logic._date.value
			logic.maskedModel.value = '25-12-2026'
			await nextTick()
			expect(logic._date.value).toBe(prevRef)

			// Changing format dynamically re-formats maskedModel from the stored Date
			props.format = 'YYYY/MM/DD'
			await nextTick()
			expect(logic.maskedModel.value).toBe('2026/12/25')
		})

		it('supports formatted string via day prop alias in default date mode', () => {
			const logic = useKDatePickerLogic({
				format: 'DD-MM-YYYY',
				day: '25-12-2026',
				definedDays: [],
				markedDays: [],
			})
			expect(logic._date.value).toEqual(new Date(2026, 11, 25))
			expect(logic.maskedModel.value).toBe('25-12-2026')
			expect(logic.calendarDay.value).toEqual(new Date(2026, 11, 25))
		})
	})
})
