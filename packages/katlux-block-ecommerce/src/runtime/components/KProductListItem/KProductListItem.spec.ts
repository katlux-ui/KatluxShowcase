import { describe, it, expect } from 'vitest'
import { formatCurrencyPrice, useKProductListItemLogic } from './KProductListItem.logic'

describe('KProductListItem currency formatting and resilience', () => {
	it('formats Turkish Lira properly with "TRY" or "TL" without throwing RangeError', () => {
		expect(() => formatCurrencyPrice(1299.5, 'TL')).not.toThrow()
		const formatted = formatCurrencyPrice(1299.5, 'TL')
		// Should format as Turkish Lira (e.g. ₺1.299,50 or 1.299,50 ₺)
		expect(formatted).toMatch(/(₺|TL|TRY)/)
		expect(formatted).toMatch(/1\.299,50|1,299\.50/)
	})

	it('uses tr-TR locale format for Turkish Lira', () => {
		const formatted = formatCurrencyPrice(1299.5, 'TRY', 'tr-TR')
		// In tr-TR: dot for thousands, comma for decimals
		expect(formatted).toContain('1.299,50')
	})

	it('safely handles non-ISO or invalid currency strings without crashing the component', () => {
		expect(() => formatCurrencyPrice(100, 'INVALID_CURRENCY_CODE')).not.toThrow()
		const result = formatCurrencyPrice(100, 'INVALID_CURRENCY_CODE')
		expect(result).toContain('100')
	})

	it('returns empty string for undefined or null prices', () => {
		expect(formatCurrencyPrice(undefined)).toBe('')
		expect(formatCurrencyPrice(null as any)).toBe('')
		expect(formatCurrencyPrice(NaN)).toBe('')
	})

	it('useKProductListItemLogic formats price reactively and safely', () => {
		const props = {
			item: {
				id: '1',
				title: 'Product 1',
				price: 2500,
				currency: 'TL'
			}
		}
		const { formattedPrice } = useKProductListItemLogic(props)
		expect(formattedPrice.value).toBeTruthy()
		expect(formattedPrice.value).toMatch(/(₺|TL|TRY)/)
	})
})
