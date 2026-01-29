import { ref, watch, onMounted } from 'vue'
import type {
	IMarkedDay,
	IDefinedDay,
} from '@nui/toolkit/components/UICalendar/types'

export interface UIDatePickerProps {
	format: string
	calendarDefinedDays: IDefinedDay[]
	calendarMarkedDays: IMarkedDay[]
}

export const UIDatePickerDefaultProps = {
	format: {
		type: String,
		default: 'DD-MM-YYYY',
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
	const _date = ref<Date | String>('')
	const maskedModel = ref<String>('')
	const calendarShow = ref(false)

	const textboxClicked = () => {
		calendarShow.value = true
	}

	const dateSelected = (date: Date) => {
		_date.value = date
		maskedModel.value = formatDate(date)
	}

	const formatDate = (date: Date): String => {
		const day = date.getDate().toString().padStart(2, '0')
		const month = (date.getMonth() + 1).toString().padStart(2, '0')
		const year = date.getFullYear()

		const customFormat = `${day}-${month}-${year}`
		return customFormat
	}

	onMounted(() => {
		maskedModel.value = _date.value.toString()
	})

	return {
		_date,
		maskedModel,
		calendarShow,
		textboxClicked,
		dateSelected,
	}
}
