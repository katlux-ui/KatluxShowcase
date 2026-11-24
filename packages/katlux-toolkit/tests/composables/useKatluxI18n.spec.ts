import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useKatluxI18n, defaultKatluxTranslations } from '#toolkit/composables/useKatluxI18n'
import KMultiTabs from '#toolkit/presets/default/components/KMultiTabs/KMultiTabs.vue'

describe('useKatluxI18n Translation Composable', () => {
	const originalUseNuxtApp = (globalThis as any).useNuxtApp
	const originalUseAppConfig = (globalThis as any).useAppConfig

	beforeEach(() => {
		vi.restoreAllMocks()
		delete (globalThis as any).useNuxtApp
		delete (globalThis as any).useAppConfig
	})

	afterEach(() => {
		if (originalUseNuxtApp !== undefined) {
			;(globalThis as any).useNuxtApp = originalUseNuxtApp
		} else {
			delete (globalThis as any).useNuxtApp
		}
		if (originalUseAppConfig !== undefined) {
			;(globalThis as any).useAppConfig = originalUseAppConfig
		} else {
			delete (globalThis as any).useAppConfig
		}
	})

	describe('Tier 1: Host Application i18n Delegation ($t and $i18n.t)', () => {
		it('delegates to nuxtApp.$t when host application provides a translation', () => {
			;(globalThis as any).useNuxtApp = () => ({
				$t: vi.fn((key: string) => {
					if (key === 'No tabs open') return 'Host App: All tabs closed'
					return key
				})
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('Host App: All tabs closed')
		})

		it('falls through to Katlux built-ins when host $t returns key unchanged (untranslated)', () => {
			;(globalThis as any).useNuxtApp = () => ({
				$t: vi.fn((key: string) => key) // host i18n has no translation for this key
			})

			const { t } = useKatluxI18n()
			// Should NOT stop at raw key, but resolve via Katlux default English dictionary
			expect(t('No tabs open')).toBe('No tabs open')
			expect(t('Dismiss')).toBe('Dismiss')
		})

		it('delegates to nuxtApp.$i18n.t when $t is nested under $i18n', () => {
			;(globalThis as any).useNuxtApp = () => ({
				$i18n: {
					t: vi.fn((key: string) => {
						if (key === 'Select an action') return 'Choisir une action'
						return key
					})
				}
			})

			const { t } = useKatluxI18n()
			expect(t('Select an action')).toBe('Choisir une action')
		})

		it('gracefully recovers when host $t throws an exception without crashing', () => {
			;(globalThis as any).useNuxtApp = () => ({
				$t: vi.fn(() => {
					throw new Error('Host i18n compiler error')
				})
			})

			const { t } = useKatluxI18n()
			// Must safely catch error and fall back to Katlux dictionary
			expect(() => t('No tabs open')).not.toThrow()
			expect(t('No tabs open')).toBe('No tabs open')
		})
	})

	describe('Tier 2 & 3: Custom Translations in appConfig', () => {
		it('prioritizes scoped custom translations (appConfig.katluxToolkit.translations[locale][key])', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: {
					locale: 'tr',
					translations: {
						tr: {
							'No tabs open': 'Özel: Hiç açık sekme yok'
						}
					}
				}
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('Özel: Hiç açık sekme yok')
		})

		it('supports flat custom translations (appConfig.katluxToolkit.translations[key])', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: {
					translations: {
						'No tabs open': 'Flat custom override for tabs'
					}
				}
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('Flat custom override for tabs')
		})

		it('scoped locale translation takes precedence over flat custom translation', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: {
					locale: 'de',
					translations: {
						'No tabs open': 'Flat fallback',
						de: {
							'No tabs open': 'Spezifisch für Deutsch'
						}
					}
				}
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('Spezifisch für Deutsch')
		})
	})

	describe('Tier 4: Built-in 24 LTR Locales Switching', () => {
		it('correctly resolves Turkish (tr) translations from built-in dictionary', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { locale: 'tr' }
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('Açık sekme yok')
			expect(t('Dismiss')).toBe('Kapat')
			expect(t('No data found')).toBe('Veri bulunamadı')
			expect(t('Dialog Window')).toBe('Pencere')
		})

		it('correctly resolves German (de) translations from built-in dictionary', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { locale: 'de' }
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('Keine Tabs geöffnet')
			expect(t('Dismiss')).toBe('Schließen')
			expect(t('No data found')).toBe('Keine Daten gefunden')
		})

		it('correctly resolves Spanish (es) translations from built-in dictionary', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { locale: 'es' }
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('No hay pestañas abiertas')
			expect(t('Dismiss')).toBe('Descartar')
			expect(t('No data found')).toBe('No se encontraron datos')
		})

		it('correctly resolves French (fr) translations from built-in dictionary', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { locale: 'fr' }
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('Aucun onglet ouvert')
			expect(t('Dismiss')).toBe('Fermer')
		})

		it('correctly resolves Japanese (ja) translations from built-in dictionary', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { locale: 'ja' }
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('開いているタブはありません')
			expect(t('Dismiss')).toBe('閉じる')
		})

		it('detects locale from nuxtApp.$i18n.locale.value (Vue I18n ref)', () => {
			;(globalThis as any).useNuxtApp = () => ({
				$i18n: {
					locale: ref('tr')
				}
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('Açık sekme yok')
		})

		it('detects locale from nuxtApp.$i18n.locale string', () => {
			;(globalThis as any).useNuxtApp = () => ({
				$i18n: {
					locale: 'es'
				}
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('No hay pestañas abiertas')
		})

		it('prioritizes toolkitConfig.locale over nuxtApp.$i18n.locale', () => {
			;(globalThis as any).useNuxtApp = () => ({
				$i18n: {
					locale: 'fr'
				}
			})
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { locale: 'tr' }
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('Açık sekme yok')
		})
	})

	describe('Tier 5 & 6: English Fallback and Unknown Keys', () => {
		it('falls back to default English dictionary for unsupported locale', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { locale: 'unsupported-locale-xyz' }
			})

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('No tabs open')
			expect(t('Dismiss')).toBe('Dismiss')
		})

		it('returns raw key when key is unknown to all dictionaries', () => {
			const { t } = useKatluxI18n()
			expect(t('Some completely unknown message string')).toBe('Some completely unknown message string')
		})
	})

	describe('Parameter Interpolation (applyParams)', () => {
		it('replaces placeholder parameters in default English strings', () => {
			const { t } = useKatluxI18n()
			expect(t('Selected {count} items', { count: 5 })).toBe('Selected 5 items')
			expect(t('{count} items selected', { count: 5 })).toBe('5 items selected')
			expect(t('{count} items selected ({excluded} excluded)', { count: 9997, excluded: 3 })).toBe('9997 items selected (3 excluded)')
			expect(t('All items selected')).toBe('All items selected')
			expect(t('All items selected ({count} excluded)', { count: 2 })).toBe('All items selected (2 excluded)')
		})

		it('replaces placeholder parameters in built-in Turkish strings', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { locale: 'tr' }
			})

			const { t } = useKatluxI18n()
			expect(t('Selected {count} items', { count: 12 })).toBe('12 öğe seçildi')
			expect(t('{count} items selected', { count: 12 })).toBe('12 öğe seçildi')
			expect(t('{count} items selected ({excluded} excluded)', { count: 9997, excluded: 3 })).toBe('9997 öğe seçildi (3 hariç)')
			expect(t('All items selected')).toBe('Tüm öğeler seçildi')
			expect(t('All items selected ({count} excluded)', { count: 2 })).toBe('Tüm öğeler seçildi (2 hariç)')
			expect(t('Actions')).toBe('İşlemler')
		})

		it('replaces placeholder parameters in built-in Spanish strings', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { locale: 'es' }
			})

			const { t } = useKatluxI18n()
			expect(t('Selected {count} items', { count: 3 })).toBe('3 elementos seleccionados')
		})

		it('replaces multiple different placeholders across raw keys', () => {
			const { t } = useKatluxI18n()
			const res = t('Showing page {page} of {total} ({percent}%)', {
				page: 2,
				total: 10,
				percent: 20
			})
			expect(res).toBe('Showing page 2 of 10 (20%)')
		})

		it('handles falsy values like numeric 0 or boolean false correctly', () => {
			const { t } = useKatluxI18n()
			expect(t('Selected {count} items', { count: 0 })).toBe('Selected 0 items')
		})

		it('leaves unprovided placeholders intact when omitted from params', () => {
			const { t } = useKatluxI18n()
			expect(t('Welcome {name}, you have {count} items', { name: 'Alice' })).toBe('Welcome Alice, you have {count} items')
		})

		it('returns unmodified string if params object is undefined', () => {
			const { t } = useKatluxI18n()
			expect(t('Selected {count} items')).toBe('Selected {count} items')
		})
	})

	describe('Environment Resilience', () => {
		it('functions seamlessly outside Nuxt environment without crashing', () => {
			delete (globalThis as any).useNuxtApp
			delete (globalThis as any).useAppConfig

			const { t } = useKatluxI18n()
			expect(t('No tabs open')).toBe('No tabs open')
			expect(t('Selected {count} items', { count: 9 })).toBe('Selected 9 items')
		})
	})

	describe('Component Integration: KMultiTabs with useKatluxI18n', () => {
		const defaultHandlers = {
			addTab: vi.fn(),
			splitScreen: vi.fn(),
			closeSplit: vi.fn()
		}

		it('renders translated "No tabs open" when a group has no tabs (English)', () => {
			const wrapper = mount(KMultiTabs, {
				props: {
					groups: [{ id: 'group-1', tabs: [] }],
					...defaultHandlers
				},
				global: {
					stubs: {
						KGrid: { template: '<div class="k-grid"><slot /></div>' },
						KTabs: true,
						KTabItem: true
					}
				}
			})

			const emptyEl = wrapper.find('.k-multi-tabs-empty')
			expect(emptyEl.exists()).toBe(true)
			expect(emptyEl.text()).toBe('No tabs open')
		})

		it('renders Turkish "Açık sekme yok" in KMultiTabs empty state when locale is tr', () => {
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { locale: 'tr' }
			})

			const wrapper = mount(KMultiTabs, {
				props: {
					groups: [{ id: 'group-1', tabs: [] }],
					...defaultHandlers
				},
				global: {
					stubs: {
						KGrid: { template: '<div class="k-grid"><slot /></div>' },
						KTabs: true,
						KTabItem: true
					}
				}
			})

			const emptyEl = wrapper.find('.k-multi-tabs-empty')
			expect(emptyEl.exists()).toBe(true)
			expect(emptyEl.text()).toBe('Açık sekme yok')
		})

		it('allows slot="empty" to override the default translated message', () => {
			const wrapper = mount(KMultiTabs, {
				props: {
					groups: [{ id: 'group-1', tabs: [] }],
					...defaultHandlers
				},
				slots: {
					empty: '<div class="custom-empty-slot">Custom Empty State</div>'
				},
				global: {
					stubs: {
						KGrid: { template: '<div class="k-grid"><slot /></div>' },
						KTabs: true,
						KTabItem: true
					}
				}
			})

			expect(wrapper.find('.custom-empty-slot').exists()).toBe(true)
			expect(wrapper.find('.custom-empty-slot').text()).toBe('Custom Empty State')
			expect(wrapper.text()).not.toContain('No tabs open')
		})
	})
})

