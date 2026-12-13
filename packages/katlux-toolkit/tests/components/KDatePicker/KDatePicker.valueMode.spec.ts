import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, reactive, ref } from 'vue'
import {
	useKDatePickerLogic,
	parseSingleDate,
	parseSingleDateOnly,
	parseDateValue,
	toDateOnlyString,
	areDateValuesEqual,
} from '#toolkit/components/KDatePicker/KDatePicker.logic'
import type { TDatePickerValueMode, KDatePickerProps } from '@katlux/toolkit/types'
import KDatePicker from '#toolkit/components/KDatePicker/KDatePicker.global.vue'
import KMaskTextbox from '#toolkit/components/KMaskTextbox/KMaskTextbox.global.vue'
import KDropdown from '#toolkit/components/KDropdown/KDropdown.global.vue'
import KCalendar from '#toolkit/components/KCalendar/KCalendar.global.vue'
import KCalendarMonth from '#toolkit/components/KCalendar/KCalendarMonth.global.vue'
import KIcon from '#toolkit/components/KIcon/KIcon.global.vue'
import KPanel from '#toolkit/components/KPanel/KPanel.global.vue'

const globalComponents = { KDatePicker, KMaskTextbox, KDropdown, KCalendar, KCalendarMonth, KIcon, KPanel }

describe('KDatePicker', () => {
	describe('Date-Only Value Mode & Calendar Validation', () => {
		it('emits canonical YYYY-MM-DD strings in single date-only mode regardless of display format', async () => {
			const model = ref<string>('')
			const emitted: string[] = []

			const Host = defineComponent({
				components: globalComponents,
				setup() {
					const onUpdate = (val: string) => {
						emitted.push(val)
						model.value = val
					}
					return { model, onUpdate }
				},
				template: `<KDatePicker valueMode="date-only" format="DD/MM/YYYY" :modelValue="model" @update:modelValue="onUpdate" isOpen />`,
			})

			const wrapper = mount(Host, {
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
			const day15 = monthComp.find('.day[data-day="15"]')
			expect(day15.exists()).toBe(true)
			await day15.trigger('click')
			await nextTick()

			expect(emitted).toHaveLength(1)
			expect(typeof emitted[0]).toBe('string')
			expect(emitted[0]).toMatch(/^\d{4}-\d{2}-15$/)
			const [y, m] = emitted[0].split('-')
			const input = wrapper.find('input').element as HTMLInputElement
			expect(input.value).toBe(`15/${m}/${y}`)

			wrapper.unmount()
		})

		it('parses typed input into YYYY-MM-DD in date-only mode and rejects calendar rollovers', async () => {
			const mode: TDatePickerValueMode = 'date-only'
			const logicProps: KDatePickerProps = {
				format: 'MM-DD-YYYY',
				valueMode: mode,
			}
			const logic = useKDatePickerLogic(logicProps)

			logic.maskedModel.value = '03-25-2026'
			await nextTick()
			expect(logic._date.value).toBe('2026-03-25')

			// Leap day valid in 2024
			logic.maskedModel.value = '02-29-2024'
			await nextTick()
			expect(logic._date.value).toBe('2024-02-29')

			// Invalid dates must be rejected without rolling over to March
			expect(parseSingleDateOnly('02-31-2026', 'MM-DD-YYYY')).toBeNull()
			expect(parseSingleDateOnly('02-29-2026', 'MM-DD-YYYY')).toBeNull()
			expect(parseSingleDateOnly('12-25-202_', 'MM-DD-YYYY')).toBeNull()
			expect(parseSingleDate('02-31-2026', 'MM-DD-YYYY')).toBeNull()
			expect(parseDateValue('2026-02-30')).toBeNull()
		})

		it('maintains identical values and formatted display across negative (UTC-8), UTC, and positive (UTC+3) timezones', () => {
			const prevTz = process.env.TZ
			try {
				const snapshots: Array<{ tz: string; model: unknown; masked: string; calDay: unknown }> = []

				for (const tz of ['America/Los_Angeles', 'UTC', 'Europe/Istanbul']) {
					process.env.TZ = tz
					const logic = useKDatePickerLogic({
						format: 'MM-DD-YYYY',
						valueMode: 'date-only',
						modelValue: '2026-03-15',
					})
					snapshots.push({
						tz,
						model: logic._date.value,
						masked: logic.maskedModel.value,
						calDay: logic.calendarDay.value,
					})
				}

				expect(snapshots).toEqual([
					{ tz: 'America/Los_Angeles', model: '2026-03-15', masked: '03-15-2026', calDay: '2026-03-15' },
					{ tz: 'UTC', model: '2026-03-15', masked: '03-15-2026', calDay: '2026-03-15' },
					{ tz: 'Europe/Istanbul', model: '2026-03-15', masked: '03-15-2026', calDay: '2026-03-15' },
				])
			} finally {
				process.env.TZ = prevTz
			}
		})

		it('normalizes ISO midnight UTC strings without day-shifting in date-only mode across negative and positive timezones', () => {
			const prevTz = process.env.TZ
			try {
				for (const tz of ['America/Los_Angeles', 'Europe/Istanbul']) {
					process.env.TZ = tz
					expect(toDateOnlyString('2026-03-15T00:00:00.000Z')).toBe('2026-03-15')
					expect(toDateOnlyString('2026-03-15')).toBe('2026-03-15')
					expect(toDateOnlyString(new Date(2026, 2, 15))).toBe('2026-03-15')
					expect(areDateValuesEqual('2026-03-15', '2026-03-15T00:00:00.000Z', 'date-only')).toBe(true)
					expect(areDateValuesEqual('2026-03-15', new Date(2026, 2, 15, 16, 45), 'date-only')).toBe(true)

					const logic = useKDatePickerLogic({
						format: 'DD.MM.YYYY',
						valueMode: 'date-only',
						modelValue: '2026-03-15T00:00:00.000Z',
					})
					expect(logic._date.value).toBe('2026-03-15')
					expect(logic.maskedModel.value).toBe('15.03.2026')
				}
			} finally {
				process.env.TZ = prevTz
			}
		})

		it('supports range selection, reversed click ordering, quick presets, typed range, and reconciliation in date-only mode', async () => {
			const wrapper = mount(KDatePicker, {
				props: {
					range: true,
					valueMode: 'date-only',
					format: 'MM-DD-YYYY',
					modelValue: ['2026-05-01', '2026-05-05'],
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

			expect((wrapper.find('input').element as HTMLInputElement).value).toBe('05-01-2026 - 05-05-2026')

			// Click later date first (day 20), then earlier date (day 10) -> auto-sorts chronologically
			const monthComp = wrapper.findComponent(KCalendarMonth)
			expect(monthComp.exists()).toBe(true)
			const day20 = monthComp.find('.day[data-day="20"]')
			const day10 = monthComp.find('.day[data-day="10"]')
			await day20.trigger('click')
			await nextTick()
			// Partial first click must not emit update:modelValue
			expect(wrapper.emitted('update:modelValue')).toBeUndefined()

			await day10.trigger('click')
			await nextTick()
			const emitted = wrapper.emitted('update:modelValue')
			expect(emitted).toBeDefined()
			expect(emitted![0][0]).toEqual(['2026-05-10', '2026-05-20'])
			expect((wrapper.find('input').element as HTMLInputElement).value).toBe('05-10-2026 - 05-20-2026')

			wrapper.unmount()

			// Quick presets and typed range in useKDatePickerLogic
			const logic = useKDatePickerLogic({
				range: true,
				valueMode: 'date-only',
				format: 'YYYY-MM-DD',
			})

			logic.applyQuickPreset('last7Days')
			expect(Array.isArray(logic._date.value)).toBe(true)
			const presetDateRange = logic._date.value as [string, string]
			expect(typeof presetDateRange[0]).toBe('string')
			expect(typeof presetDateRange[1]).toBe('string')
			expect(presetDateRange[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/)
			expect(presetDateRange[1]).toMatch(/^\d{4}-\d{2}-\d{2}$/)
			expect(presetDateRange[0] <= presetDateRange[1]).toBe(true)

			logic.maskedModel.value = '2026-06-20 - 2026-06-05'
			await nextTick()
			expect(logic._date.value).toEqual(['2026-06-05', '2026-06-20'])

			// Incomplete range edit reconciles back to committed modelValue
			const committed = useKDatePickerLogic({
				range: true,
				valueMode: 'date-only',
				format: 'DD/MM/YYYY',
				modelValue: ['2026-04-02', '2026-04-12'],
			})
			committed.maskedModel.value = '10/04/2026 - '
			await nextTick()
			committed.reconcileIncompleteRange()
			expect(committed._date.value).toEqual(['2026-04-02', '2026-04-12'])
			expect(committed.maskedModel.value).toBe('02/04/2026 - 12/04/2026')
		})

		it('updates formatted display on format change and re-normalizes on dynamic valueMode change', async () => {
			const props = reactive<any>({
				format: 'YYYY-MM-DD',
				valueMode: 'date',
				modelValue: new Date(2026, 7, 19),
			})

			const logic = useKDatePickerLogic(props)
			expect(logic.maskedModel.value).toBe('2026-08-19')

			props.valueMode = 'date-only'
			await nextTick()
			expect(logic._date.value).toBe('2026-08-19')

			props.format = 'DD.MM.YYYY'
			await nextTick()
			expect(logic.maskedModel.value).toBe('19.08.2026')
		})

		it('translates quickPresets labels via useKatluxI18n', () => {
			const prevUseAppConfig = (globalThis as any).useAppConfig
			try {
				;(globalThis as any).useAppConfig = () => ({
					katluxToolkit: {
						locale: 'tr',
					},
				})
				const logic = useKDatePickerLogic({
					format: 'YYYY-MM-DD',
					range: true,
				})
				expect(logic.quickPresets.map(p => p.label)).toEqual([
					'Bugün',
					'Dün',
					'Son 7 Gün',
					'Son 30 Gün',
					'Bu Ay',
				])
			} finally {
				;(globalThis as any).useAppConfig = prevUseAppConfig
			}
		})
	})

	describe('Single-Mode Input Clearing', () => {
		it('emits update:modelValue when clearing the input text in single-date mode', async () => {
			const model = ref<any>(new Date(2026, 2, 15))
			const emitted: any[] = []

			const Host = defineComponent({
				components: globalComponents,
				setup() {
					const onUpdate = (val: any) => {
						emitted.push(val)
						model.value = val
					}
					return { model, onUpdate }
				},
				template: `<KDatePicker format="DD.MM.YYYY" :modelValue="model" @update:modelValue="onUpdate" />`,
			})

			const wrapper = mount(Host, {
				global: {
					components: globalComponents,
					stubs: { Teleport: { template: '<div><slot /></div>' } },
				},
			})
			await nextTick()

			const input = wrapper.find('input')
			expect((input.element as HTMLInputElement).value).toBe('15.03.2026')

			await input.setValue('')
			await nextTick()
			await nextTick()

			expect(emitted).toEqual([''])
			expect(model.value).toBe('')

			wrapper.unmount()
		})

		it('emits update:modelValue when clearing the input text in single date-only mode', async () => {
			const model = ref<string>('2026-03-15')
			const emitted: any[] = []

			const Host = defineComponent({
				components: globalComponents,
				setup() {
					const onUpdate = (val: any) => {
						emitted.push(val)
						model.value = val
					}
					return { model, onUpdate }
				},
				template: `<KDatePicker valueMode="date-only" format="YYYY-MM-DD" :modelValue="model" @update:modelValue="onUpdate" />`,
			})

			const wrapper = mount(Host, {
				global: {
					components: globalComponents,
					stubs: { Teleport: { template: '<div><slot /></div>' } },
				},
			})
			await nextTick()

			const input = wrapper.find('input')
			expect((input.element as HTMLInputElement).value).toBe('2026-03-15')

			await input.setValue('')
			await nextTick()
			await nextTick()

			expect(emitted).toEqual([''])
			expect(model.value).toBe('')

			wrapper.unmount()
		})
	})
})
