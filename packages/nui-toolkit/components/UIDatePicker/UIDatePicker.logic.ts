import { ref, watch, onMounted, computed } from 'vue'
import type {
	IMarkedDay,
	IDefinedDay,
} from '@nui/toolkit/components/UICalendar/types.ts'

export interface UIDatePickerProps {
	format: string
	day?: Date | string
	calendarDefinedDays: IDefinedDay[]
	calendarMarkedDays: IMarkedDay[]
}

export const UIDatePickerDefaultProps = {
	format: {
		type: String,
		default: 'MM-DD-YYYY',
	},
	day: {
		type: [Date, String],
		default: undefined,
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

export function useUIDatePickerLogic(props: UIDatePickerProps) {
	const _date = ref<Date | string>('')
	const maskedModel = ref<string>('')
	const calendarShow = ref(false)

	const textboxClicked = () => {
		calendarShow.value = true
	}

	const dateSelected = (date: Date) => {
		console.log('Date selected:', date)
		_date.value = date
		const formatted = formatDate(date)
		console.log('Formatted date:', formatted)
		maskedModel.value = formatted
		console.log('maskedModel.value after update:', maskedModel.value)
		calendarShow.value = false // Close the calendar after selection
	}

	const formatDate = (date: Date): string => {
		const day = date.getDate().toString().padStart(2, '0')
		const month = (date.getMonth() + 1).toString().padStart(2, '0')
		const year = date.getFullYear()

		// Use the format prop to build the formatted string
		let formattedDate = props.format
		formattedDate = formattedDate.replace('DD', day)
		formattedDate = formattedDate.replace('MM', month)
		formattedDate = formattedDate.replace('YYYY', year.toString())

		return formattedDate
	}

	onMounted(() => {
		maskedModel.value = _date.value.toString()
	})

	// Compute calendar day - use prop if provided, otherwise use current date
	const calendarDay = computed(() => {
		if (props.day) {
			return props.day
		}
		// Default to current date
		return new Date()
	})

	return {
		_date,
		maskedModel,
		calendarShow,
		calendarDay,
		textboxClicked,
		dateSelected,
	}
}
