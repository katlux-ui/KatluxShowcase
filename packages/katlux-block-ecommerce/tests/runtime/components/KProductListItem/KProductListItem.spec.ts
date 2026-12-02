import { describe, it, expect } from 'vitest'
import { formatCurrencyPrice, useKProductListItemLogic } from '#block-ecommerce/components/KProductListItem/KProductListItem.logic'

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

	it('provides deterministic currency formatting for USD and EUR when locale is omitted', () => {
		const usd = formatCurrencyPrice(1234.56, 'USD')
		expect(usd).toContain('1,234.56')

		const eur = formatCurrencyPrice(1234.56, 'EUR')
		// In de-DE: 1.234,56 €
		expect(eur).toMatch(/1\.234,56/)
	})

	it('falls back to placeholder when image fails to load', async () => {
		const { mount } = await import('@vue/test-utils')
		const { default: KProductListItem } = await import('#block-ecommerce/components/KProductListItem/KProductListItem.vue')

		const wrapper = mount(KProductListItem, {
			props: {
				item: {
					id: 1,
					title: 'Broken Image Product',
					price: 100,
					image: 'https://example.com/broken.jpg'
				}
			},
			global: {
				stubs: {
					KIcon: { template: '<i class="k-icon-stub" />' },
					KButton: { template: '<button><slot /></button>' }
				}
			}
		})

		// Initially image is rendered
		expect(wrapper.find('img').exists()).toBe(true)
		expect(wrapper.find('.item-image-placeholder').exists()).toBe(false)

		// Trigger error on image
		await wrapper.find('img').trigger('error')

		// Now fallback placeholder is rendered, img is gone
		expect(wrapper.find('img').exists()).toBe(false)
		expect(wrapper.find('.item-image-placeholder').exists()).toBe(true)
	})
})
