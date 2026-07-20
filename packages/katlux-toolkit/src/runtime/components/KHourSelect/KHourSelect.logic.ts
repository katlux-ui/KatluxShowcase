import { ref, computed, watch } from 'vue'

export interface KHourSelectProps {
	label?: string
	step?: number
	format?: string
	startHour?: string
	endHour?: string
	modelValue?: string
}

export const KHourSelectDefaultProps = {
	label: {
		type: String,
		default: '',
	},
	step: {
		type: Number,
		default: 30, // minutes
	},
	format: {
		type: String,
		default: 'HH:mm',
	},
	startHour: {
		type: String,
		default: '00:00',
	},
	endHour: {
		type: String,
		default: undefined, // will be computed as one step before 00:00
	},
	modelValue: {
		type: String,
		default: '',
	},
}

export function useKHourSelectLogic(props: KHourSelectProps) {
	const selectedTime = ref(props.modelValue || '')

	// Generate time slots based on step
	const timeSlots = computed(() => {
		const slots: string[] = []
		const stepMinutes = props.step || 30

		// Parse start hour
		const [startHourNum, startMinNum] = (props.startHour || '00:00').split(':').map(Number)
		let totalMinutes = startHourNum * 60 + startMinNum

		// Calculate end time (one step before 00:00 if not specified)
		let endTotalMinutes: number
		if (props.endHour) {
			const [endHourNum, endMinNum] = props.endHour.split(':').map(Number)
			endTotalMinutes = endHourNum * 60 + endMinNum
		} else {
			// One step before midnight (24:00 - step)
			endTotalMinutes = 24 * 60 - stepMinutes
		}

		// Generate slots
		while (totalMinutes <= endTotalMinutes) {
			const hours = Math.floor(totalMinutes / 60)
			const minutes = totalMinutes % 60
			const timeStr = formatTime(hours, minutes, props.format || 'HH:mm')
			slots.push(timeStr)
			totalMinutes += stepMinutes
		}

		return slots
	})

	const formatTime = (hours: number, minutes: number, format: string): string => {
		const h24 = hours
		const h12 = hours % 12 || 12
		const period = hours < 12 ? 'AM' : 'PM'

		let formatted = format
		formatted = formatted.replace('HH', h24.toString().padStart(2, '0'))
		formatted = formatted.replace('hh', h12.toString().padStart(2, '0'))
		formatted = formatted.replace('mm', minutes.toString().padStart(2, '0'))
		formatted = formatted.replace('A', period)
		formatted = formatted.replace('a', period.toLowerCase())

		return formatted
	}

	const selectTime = (time: string) => {
		selectedTime.value = time
	}

	watch(() => props.modelValue, (val) => {
		selectedTime.value = val || ''
	})

	return {
		timeSlots,
		selectedTime,
		selectTime,
	}
}
