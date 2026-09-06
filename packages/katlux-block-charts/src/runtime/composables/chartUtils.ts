/**
 * Robust numerical utilities for Katlux chart engine.
 * Prevents call stack overflow on large datasets (100k+ points)
 * and safely normalizes unparsed or localized number strings.
 */

export function cleanNumber(val: any, fallback = 0): number {
	if (val === null || val === undefined) return fallback
	if (typeof val === 'number') {
		return Number.isFinite(val) ? val : fallback
	}
	if (typeof val === 'string') {
		let s = val.trim()
		if (!s) return fallback
		// Remove spaces inside number, e.g. "1, 200" -> "1,200"
		s = s.replace(/\s+/g, '')

		// Detect European vs US notation
		if (s.includes('.') && s.includes(',')) {
			if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
				// European format: 1.234,56 -> 1234.56
				s = s.replace(/\./g, '').replace(',', '.')
			} else {
				// US format: 1,234.56 -> 1234.56
				s = s.replace(/,/g, '')
			}
		} else if (s.includes(',')) {
			const parts = s.split(',')
			if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
				s = s.replace(/,/g, '')
			} else {
				s = s.replace(',', '.')
			}
		}

		const num = Number(s)
		return Number.isFinite(num) ? num : fallback
	}
	return fallback
}

export function safeMax(arr: number[], fallback = 0): number {
	if (!arr || arr.length === 0) return fallback
	let max = -Infinity
	let found = false
	for (let i = 0; i < arr.length; i++) {
		const v = arr[i]
		if (typeof v === 'number' && Number.isFinite(v)) {
			if (!found || v > max) {
				max = v
				found = true
			}
		}
	}
	return found ? max : fallback
}

export function safeMin(arr: number[], fallback = 0): number {
	if (!arr || arr.length === 0) return fallback
	let min = Infinity
	let found = false
	for (let i = 0; i < arr.length; i++) {
		const v = arr[i]
		if (typeof v === 'number' && Number.isFinite(v)) {
			if (!found || v < min) {
				min = v
				found = true
			}
		}
	}
	return found ? min : fallback
}
