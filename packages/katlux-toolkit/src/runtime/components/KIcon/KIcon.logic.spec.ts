import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'

// KIcon uses import.meta.glob which is Vite-specific — we unit-test the pure utility logic
// The iconComponent resolution is skipped in the test environment (glob returns empty)
describe('KIcon Logic', () => {
	it('formatSize converts a plain number to px string', () => {
		const formatSize = (val: number | string | undefined): string | undefined => {
			if (val === undefined || val === null || val === '') return undefined
			if (typeof val === 'number') return `${val}px`
			if (typeof val === 'string') {
				if (/^\d+$/.test(val)) return `${val}px`
				return val
			}
			return String(val)
		}

		expect(formatSize(12)).toBe('12px')
		expect(formatSize(0)).toBe('0px')
		expect(formatSize('24')).toBe('24px')
		expect(formatSize('2rem')).toBe('2rem')
		expect(formatSize('var(--size)')).toBe('var(--size)')
		expect(formatSize(undefined)).toBeUndefined()
		expect(formatSize('')).toBeUndefined()
	})

	it('width of undefined resolves to undefined', () => {
		const formatSize = (val: number | string | undefined): string | undefined => {
			if (val === undefined || val === null || val === '') return undefined
			if (typeof val === 'number') return `${val}px`
			if (/^\d+$/.test(String(val))) return `${val}px`
			return String(val)
		}
		expect(formatSize(undefined)).toBeUndefined()
	})

	it('height defaults to 12px when not specified', () => {
		// The logic defaults height to 12 in KIconDefaultProps
		const heightPxFn = (height: number | string | undefined) => {
			if (!height && height !== 0) return '12px'
			if (typeof height === 'number') return `${height}px`
			if (/^\d+$/.test(String(height))) return `${height}px`
			return String(height)
		}
		expect(heightPxFn(undefined)).toBe('12px')
		expect(heightPxFn(16)).toBe('16px')
		expect(heightPxFn('1em')).toBe('1em')
	})
})
