import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { setGlobalDataProviderConfig } from '../../services/DataProvider/ADataProvider'
import type { IDataProviderOptions } from '../../services/types'

describe('TASK-099: Unified DataProvider Locale Resolution', () => {
	const originalUseNuxtApp = (globalThis as any).useNuxtApp
	const originalUseAppConfig = (globalThis as any).useAppConfig

	beforeEach(() => {
		setGlobalDataProviderConfig({ locale: undefined })
		delete (globalThis as any).useNuxtApp
		delete (globalThis as any).useAppConfig
	})

	afterEach(() => {
		setGlobalDataProviderConfig({ locale: undefined })
		if (originalUseNuxtApp !== undefined) {
			(globalThis as any).useNuxtApp = originalUseNuxtApp
		} else {
			delete (globalThis as any).useNuxtApp
		}
		if (originalUseAppConfig !== undefined) {
			(globalThis as any).useAppConfig = originalUseAppConfig
		} else {
			delete (globalThis as any).useAppConfig
		}
	})

	it('returns undefined when instance, project, and platform/i18n locales are all unset', () => {
		const dp = new CFlatClientDataProvider({ initialLoad: false })
		expect(dp.locale).toBeUndefined()
	})

	it('falls back to platform/i18n locale (string or ref) when instance and project locales are unset', () => {
		;(globalThis as any).useNuxtApp = () => ({ $i18n: { locale: 'de-DE' } })
		const dp = new CFlatClientDataProvider({ initialLoad: false })
		expect(dp.locale).toBe('de-DE')

		;(globalThis as any).useNuxtApp = () => ({ $i18n: { locale: { value: 'fr-FR' } } })
		expect(dp.locale).toBe('fr-FR')
	})

	it('uses project-level locale from global provider config or app.config over platform/i18n', () => {
		;(globalThis as any).useNuxtApp = () => ({ $i18n: { locale: 'en-US' } })
		;(globalThis as any).useAppConfig = () => ({ katluxProviders: { locale: 'es-ES' } })

		const dp = new CFlatClientDataProvider({ initialLoad: false })
		expect(dp.locale).toBe('es-ES')

		setGlobalDataProviderConfig({ locale: 'tr-TR' })
		expect(dp.locale).toBe('tr-TR')
	})

	it('prefers instance option locale and runtime mutation over project and platform locales', () => {
		;(globalThis as any).useNuxtApp = () => ({ $i18n: { locale: 'en-US' } })
		;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { locale: 'es-ES' } })
		setGlobalDataProviderConfig({ locale: 'de-DE' })

		const options: IDataProviderOptions = { locale: 'tr-TR', initialLoad: false }
		const dp = new CFlatClientDataProvider(options)
		expect(dp.locale).toBe('tr-TR')

		dp.locale = 'ja-JP'
		expect(dp.locale).toBe('ja-JP')

		dp.locale = undefined
		expect(dp.locale).toBe('de-DE')
	})
})

