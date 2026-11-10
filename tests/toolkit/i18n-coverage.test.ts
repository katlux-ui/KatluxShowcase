import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { builtInLocales, en, tr } from '../../packages/katlux-toolkit/src/runtime/composables/locales'
import { useKatluxI18n, defaultKatluxTranslations } from '../../packages/katlux-toolkit/src/runtime/composables/useKatluxI18n'

describe('Katlux i18n Translation & Coverage Tests (DEBT-002)', () => {
	const originalAppConfig = (globalThis as any).useAppConfig

	beforeEach(() => {
		delete (globalThis as any).useAppConfig
		delete (globalThis as any).useNuxtApp
	})

	afterEach(() => {
		if (originalAppConfig) {
			;(globalThis as any).useAppConfig = originalAppConfig
		} else {
			delete (globalThis as any).useAppConfig
		}
		delete (globalThis as any).useNuxtApp
	})

	it('includes all required technical debt keys in en and tr dictionaries', () => {
		const requiredKeys = [
			'Select an item',
			'Search...',
			'Close',
			'Alert',
			'Today',
			'Clear',
			'No data found',
			'Dismiss',
			'Apply',
			'Data Table',
			'No result',
			'Dialog Window',
			'Toggle node'
		]

		for (const key of requiredKeys) {
			expect(en[key], `Missing English key: ${key}`).toBeDefined()
			expect(tr[key], `Missing Turkish key: ${key}`).toBeDefined()
			expect(en[key].length).toBeGreaterThan(0)
			expect(tr[key].length).toBeGreaterThan(0)
		}
	})

	it('guarantees key parity across all 24 built-in language dictionaries', () => {
		const englishKeys = Object.keys(en)
		expect(englishKeys.length).toBeGreaterThanOrEqual(35)

		for (const [langCode, dict] of Object.entries(builtInLocales)) {
			for (const key of englishKeys) {
				expect(dict[key], `Language '${langCode}' is missing key '${key}'`).toBeDefined()
			}
		}
	})

	it('resolves translations in default English when outside Nuxt context', () => {
		const { t } = useKatluxI18n()

		expect(t('Data Table')).toBe('Data Table')
		expect(t('No data found')).toBe('No data found')
		expect(t('Today')).toBe('Today')
		expect(t('Selected {count} items', { count: 5 })).toBe('Selected 5 items')
	})

	it('switches locale dynamically via appConfig.katluxToolkit.locale', () => {
		;(globalThis as any).useAppConfig = () => ({
			katluxToolkit: {
				locale: 'tr'
			}
		})

		const { t } = useKatluxI18n()

		expect(t('Data Table')).toBe('Veri Tablosu')
		expect(t('No data found')).toBe('Veri bulunamadı')
		expect(t('Today')).toBe('Bugün')
		expect(t('Clear')).toBe('Temizle')
		expect(t('Close')).toBe('Kapat')
		expect(t('Select an item')).toBe('Bir öğe seçiniz')
		expect(t('Search...')).toBe('Ara...')
		expect(t('Selected {count} items', { count: 3 })).toBe('3 öğe seçildi')
	})

	it('falls back gracefully to English and raw key when key is unknown', () => {
		;(globalThis as any).useAppConfig = () => ({
			katluxToolkit: {
				locale: 'tr'
			}
		})

		const { t } = useKatluxI18n()

		// Unknown key falls back to raw key
		expect(t('Nonexistent Key Here')).toBe('Nonexistent Key Here')
	})
})
