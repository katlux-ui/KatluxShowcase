import type { TDatePickerValueMode, IDateParts } from '@katlux/toolkit/types'

export function isValidCalendarDate(year: number, month: number, day: number): boolean {
	if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false
	if (year < 0 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return false
	const utc = new Date(Date.UTC(year, month - 1, day))
	utc.setUTCFullYear(year)
	return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
}

export function formatCalendarDateOnly(year: number, month: number, day: number): string {
	const y = year.toString().padStart(4, '0')
	const m = month.toString().padStart(2, '0')
	const d = day.toString().padStart(2, '0')
	return `${y}-${m}-${d}`
}

function parseSingleDateParts(str: string, format: string): IDateParts | null {
	if (!str || !format) return null
	const trimmed = str.trim()
	if (trimmed.length !== format.length) return null

	let day = '', month = '', year = ''

	for (let i = 0; i < format.length; i++) {
		const char = format[i]
		if (char === 'M') {
			month += trimmed[i] || ''
		} else if (char === 'D') {
			day += trimmed[i] || ''
		} else if (char === 'Y') {
			year += trimmed[i] || ''
		} else if (trimmed[i] !== char) {
			return null
		}
	}

	if (/^\d{2}$/.test(month) && /^\d{2}$/.test(day) && /^\d{4}$/.test(year)) {
		const y = parseInt(year, 10)
		const m = parseInt(month, 10)
		const d = parseInt(day, 10)
		if (isValidCalendarDate(y, m, d)) {
			return { year: y, month: m, day: d }
		}
	}
	return null
}

export function parseSingleDate(str: string, format: string): Date | null {
	const parts = parseSingleDateParts(str, format)
	if (!parts) return null
	const d = new Date(parts.year, parts.month - 1, parts.day)
	if (parts.year < 100) d.setFullYear(parts.year)
	return isNaN(d.getTime()) ? null : d
}

export function parseSingleDateOnly(str: string, format: string): string | null {
	const parts = parseSingleDateParts(str, format)
	if (!parts) return null
	return formatCalendarDateOnly(parts.year, parts.month, parts.day)
}

export function toDateOnlyString(val: unknown, format?: string): string | null {
	if (!val) return null
	if (val instanceof Date) {
		if (isNaN(val.getTime())) return null
		return formatCalendarDateOnly(val.getFullYear(), val.getMonth() + 1, val.getDate())
	}
	if (typeof val === 'string' || val instanceof String) {
		const str = val.toString().trim()
		if (format) {
			const formatted = parseSingleDateOnly(str, format)
			if (formatted) return formatted
		}
		const isoPrefixMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/)
		if (isoPrefixMatch) {
			const y = parseInt(isoPrefixMatch[1], 10)
			const m = parseInt(isoPrefixMatch[2], 10)
			const d = parseInt(isoPrefixMatch[3], 10)
			return isValidCalendarDate(y, m, d) ? formatCalendarDateOnly(y, m, d) : null
		}
		if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(str)) {
			return null
		}
		const d = new Date(str)
		if (!isNaN(d.getTime())) {
			return formatCalendarDateOnly(d.getFullYear(), d.getMonth() + 1, d.getDate())
		}
		return null
	}
	return null
}

export function parseDateValue(val: unknown, format?: string): Date | null {
	if (!val) return null
	if (val instanceof Date) return isNaN(val.getTime()) ? null : val
	if (typeof val === 'string' || val instanceof String) {
		const str = val.toString().trim()
		if (format) {
			const formatted = parseSingleDate(str, format)
			if (formatted) return formatted
		}
		const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/)
		if (isoMatch) {
			const y = parseInt(isoMatch[1], 10)
			const m = parseInt(isoMatch[2], 10)
			const dNum = parseInt(isoMatch[3], 10)
			if (!isValidCalendarDate(y, m, dNum)) return null
			const d = new Date(y, m - 1, dNum)
			if (y < 100) d.setFullYear(y)
			return isNaN(d.getTime()) ? null : d
		}
		const isoPrefixMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})[T\s].*$/)
		if (isoPrefixMatch) {
			const y = parseInt(isoPrefixMatch[1], 10)
			const m = parseInt(isoPrefixMatch[2], 10)
			const dNum = parseInt(isoPrefixMatch[3], 10)
			if (!isValidCalendarDate(y, m, dNum)) return null
		}
		if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(str)) {
			return null
		}
	}
	const d = new Date(val as string | number)
	return isNaN(d.getTime()) ? null : d
}

export function areDateValuesEqual(a: unknown, b: unknown, valueMode: TDatePickerValueMode = 'date', format?: string): boolean {
	if (Array.isArray(a) && Array.isArray(b)) {
		if (a.length !== b.length) return false
		return a.every((item, i) => areDateValuesEqual(item, b[i], valueMode, format))
	}
	if (!a && !b) return true
	if (!a || !b) return false
	if (valueMode === 'date-only') {
		const s1 = toDateOnlyString(a, format)
		const s2 = toDateOnlyString(b, format)
		return Boolean(s1 && s2 && s1 === s2)
	}
	const d1 = parseDateValue(a, format)
	const d2 = parseDateValue(b, format)
	if (d1 && d2) return d1.getTime() === d2.getTime()
	return false
}
