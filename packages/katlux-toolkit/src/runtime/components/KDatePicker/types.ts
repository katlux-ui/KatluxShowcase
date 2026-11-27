import type { IMarkedDay, IDefinedDay } from '../KCalendar/types'

export interface IDatePickerQuickPreset {
	id: string
	label: string
}

export type TDatePickerValueMode = 'date' | 'date-only'

export interface IDateParts {
	year: number
	month: number
	day: number
}

export interface KDatePickerProps {
	label?: string
	format: string
	day?: Date | string | (Date | string | null)[]
	modelValue?: Date | string | (Date | string | null)[]
	valueMode?: TDatePickerValueMode
	isOpen?: boolean
	showClear?: boolean
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	teleportTo?: string
	placeholder?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	align?: 'left' | 'right'
	range?: boolean
	viewCount?: number
}

