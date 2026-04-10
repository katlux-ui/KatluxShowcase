import { ref, watch, onMounted, computed, type PropType } from 'vue'
import type {
	IMarkedDay,
	IDefinedDay,
} from '@katlux/toolkit/components/KCalendar/types.ts'

export interface KDateTimePickerProps {
	format?: string
	timeFormat?: string
	day?: Date | string
	timeStep?: number
	calendarDefinedDays?: IDefinedDay[]
	calendarMarkedDays?: IMarkedDay[]
}

export const KDateTimePickerDefaultProps = {
	format: {
		type: String,
		default: 'MM-DD-YYYY HH:mm',
	},
	timeFormat: {
		type: String,
		default: 'HH:mm',
	},
	day: {
		type: [Date, String],
		default: undefined,
	},
	timeStep: {
		type: Number,
		default: 30,
	},
	calendarDefinedDays: {
		type: Array as PropType<IDefinedDay[]>,
		default: () => [],
	},
	calendarMarkedDays: {
		type: Array as PropType<IMarkedDay[]>,
		default: () => [],
	},
}

export function useKDateTimePickerLogic(props: KDateTimePickerProps) {
	const _date = ref<Date | string>('')
	const _time = ref<string>('')
	const maskedModel = ref<string>('')
	const calendarShow = ref(false)

	const textboxClicked = () => {
		calendarShow.value = true
	}

	const dateSelected = (date: Date) => {
		_date.value = date
		updateMaskedModel()
	}

	const timeSelected = (time: string) => {
		_time.value = time
		updateMaskedModel()
		calendarShow.value = false
	}

	const updateMaskedModel = () => {
		if (_date.value && _time.value) {
			const dateStr = formatDate(_date.value as Date)
			maskedModel.value = `${dateStr} ${_time.value}`
		}
	}

	const formatDate = (date: Date): string => {
		const day = date.getDate().toString().padStart(2, '0')
		const month = (date.getMonth() + 1).toString().padStart(2, '0')
		const year = date.getFullYear()

		// Extract date part from format (before time part)
		const dateFormat = props.format?.split(' ')[0] || 'MM-DD-YYYY'
		let formattedDate = dateFormat
		formattedDate = formattedDate.replace('DD', day)
		formattedDate = formattedDate.replace('MM', month)
		formattedDate = formattedDate.replace('YYYY', year.toString())

		return formattedDate
	}

	// Compute calendar day - use prop if provided, otherwise use current date
	const calendarDay = computed(() => {
		if (props.day) {
			return props.day
		}
		return new Date()
	})

	onMounted(() => {
		if (props.day) {
			_date.value = props.day
			if (typeof _date.value === 'string' && _date.value.includes(':')) {
				const parts = _date.value.split(' ')
				_time.value = parts[1] || ''
			}
			updateMaskedModel()
		}
	})

	return {
		_date,
		_time,
		maskedModel,
		calendarShow,
		calendarDay,
		textboxClicked,
		dateSelected,
		timeSelected,
	}
}

