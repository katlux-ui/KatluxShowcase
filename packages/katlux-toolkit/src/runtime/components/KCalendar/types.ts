// Type for marked day types
export type TMarkedDayType = 'default' | 'success' | 'error' | 'warning' | 'primary' | 'secondary' | 'dark'


// 3-letter day names
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export type TDAY_NAME = typeof DAY_NAMES[number];

export type TDayOfYear = {
	month: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 // 1-12 only
	day: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31 // 1-31 only
}

// Interface for styling individual days
export interface IDayStyle {
	isOffday?: boolean
	isBold?: boolean
	isUnderlined?: boolean
	isDisabled?: boolean
	isCircled?: boolean
}

export interface IDefinedDay {
	date: Date | string | IRecurringDate
	dayStyle?: IDayStyle
}

// Interface for marked days in the calendar
export interface IMarkedDay extends IDefinedDay {
	type?: TMarkedDayType
	label?: string
	description?: string
}

// Interface for recurring dates in the calendar
export interface IRecurringDate {
	startDate?: Date | string // when to start
	endDate?: Date | string // Untill when to occur
	occurrenceCountLimit?: number // How many times to occur
	recurringRules: IRecurringRule[] // At least one recurring rule is required
}

// Interface for recurring rules in the calendar
export interface IRecurringRule {
	unit: 'week' | 'month' | 'year'
	unitOccuranceStartIndex?: number // start from xth occurance
	unitOccurrenceLimit?: number // in every x unit
	reverse?: boolean //reverse check
	
	daysOfWeek?: TDAY_NAME[] // ['Mon', 'Tue', ...]
	daysOfMonth?: number[] // 1-31
	daysOfYear?: TDayOfYear[] // 1-366
	//matchingDayStyle?: DayStyle // Matcing day style to occur 
}

export interface KCalendarProps {
	view?: string
	viewCount?: number
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	day?: Date | String
	selectedDay?: Date | String | (Date | String | null)[]
	modelValue?: Date | String | (Date | String | null)[]
	range?: boolean
	min?: Date | string | null
	max?: Date | string | null
}

export interface KCalendarEmits {
	(e: 'update:selectedDay', value: Date | String | [Date, Date] | (Date | String | null)[]): void
	(e: 'update:modelValue', value: Date | String | [Date, Date] | (Date | String | null)[]): void
	(e: 'dayClicked', date: Date, marked: IMarkedDay[]): void
}

export interface KCalendarMonthProps {
	month: number
	year: number
	showingDate?: Date
	startingWeekday?: string
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	selectedDay?: Date | string | (Date | string | null)[]
	range?: boolean
	hoverDate?: Date | null
	min?: Date | string | null
	max?: Date | string | null
}

export interface KCalendarMonthEmits {
	(e: 'update:selectedDay', value: Date | string | (Date | string | null)[]): void
	(e: 'dayClicked', value: Date | string): void
	(e: 'dayHover', value: Date | null): void
}
