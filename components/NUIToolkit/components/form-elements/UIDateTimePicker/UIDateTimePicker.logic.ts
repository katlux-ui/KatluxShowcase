import { ref, watch, onMounted } from 'vue'
import type {
	IMarkedDay,
	IDefinedDay,
} from '~/components/NUIToolkit/components/presentation/UICalendar/types'

export interface UIDateTimePickerProps {
	format: string
	calendarDefinedDays: IDefinedDay[]
	calendarMarkedDays: IMarkedDay[]
}

export const UIDateTimePickerDefaultProps = {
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

export function useUIDateTimePickerLogic(props: UIDateTimePickerProps) {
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
