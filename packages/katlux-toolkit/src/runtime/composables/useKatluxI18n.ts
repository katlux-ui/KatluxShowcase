import { en, builtInLocales } from './locales'
import { useNuxtApp, useAppConfig } from '#app'
import type {
	IKatluxI18nAppConfigLike,
	IKatluxI18nGlobals,
	IKatluxI18nNuxtAppLike,
	TKatluxI18nParams
} from '@katlux/toolkit/types'

export const defaultKatluxTranslations = en

/**
 * Resilient translation composable for Katlux Toolkit components.
 * 
 * Lookup Order:
 * 1. nuxtApp.$t (if @nuxtjs/i18n or vue-i18n is available)
 * 2. appConfig.katluxToolkit.translations[locale][key]
 * 3. appConfig.katluxToolkit.translations[key]
 * 4. Built-in LTR locale dictionary (en, es, fr, de, pt, it, nl, pl, ru, uk, zh, ja, ko, hi, bn, id, vi, th, sv, da, fi, cs, el)
 * 5. Built-in default English dictionary
 * 6. Raw key string
 */
export function useKatluxI18n() {
	const globals = globalThis as unknown as IKatluxI18nGlobals

	let nuxtApp: IKatluxI18nNuxtAppLike | null = null
	try {
		nuxtApp = (typeof globals.useNuxtApp === 'function')
			? globals.useNuxtApp()
			: (useNuxtApp() as IKatluxI18nNuxtAppLike)
	} catch {
		try {
			if (typeof globals.useNuxtApp === 'function') {
				nuxtApp = globals.useNuxtApp()
			}
		} catch {
			// Outside Nuxt context
		}
	}

	let appConfig: IKatluxI18nAppConfigLike | null = null
	try {
		appConfig = (typeof globals.useAppConfig === 'function')
			? globals.useAppConfig()
			: (useAppConfig() as IKatluxI18nAppConfigLike)
	} catch {
		try {
			if (typeof globals.useAppConfig === 'function') {
				appConfig = globals.useAppConfig()
			}
		} catch {
			// Outside Nuxt context
		}
	}

	const toolkitConfig = appConfig?.katluxToolkit || {}
	const customTranslations = toolkitConfig.translations || {}

	const t = (key: string, params?: TKatluxI18nParams): string => {
		// 1. Try consumer app's i18n ($t or $i18n.t)
		const translateFn = (nuxtApp && typeof nuxtApp.$t === 'function')
			? nuxtApp.$t
			: (nuxtApp?.$i18n && typeof nuxtApp.$i18n.t === 'function' ? nuxtApp.$i18n.t.bind(nuxtApp.$i18n) : null)

		if (translateFn) {
			try {
				const res = translateFn(key, params)
				if (res && res !== key) return res
			} catch {
				// Fallback on error
			}
		}

		// Determine current active locale
		const rawLocale = nuxtApp?.$i18n?.locale
		const i18nLocale = typeof rawLocale === 'string'
			? rawLocale
			: (rawLocale?.value ?? nuxtApp?.i18n?.locale?.value)
		const currentLocale = toolkitConfig.locale || i18nLocale || 'en'

		// 2. Check language-specific custom translations: appConfig.katluxToolkit.translations[locale][key]
		const langEntry = customTranslations[currentLocale]
		if (langEntry && typeof langEntry === 'object') {
			if (langEntry[key]) {
				return applyParams(langEntry[key], params)
			}
		}

		// 3. Check flat custom translations: appConfig.katluxToolkit.translations[key]
		const flatEntry = customTranslations[key]
		if (typeof flatEntry === 'string') {
			return applyParams(flatEntry, params)
		}

		// 4. Check built-in LTR country language dictionary
		const builtInDict = builtInLocales[currentLocale]
		if (builtInDict && builtInDict[key]) {
			return applyParams(builtInDict[key], params)
		}

		// 5. Fallback to built-in default English dictionary
		if (defaultKatluxTranslations[key]) {
			return applyParams(defaultKatluxTranslations[key], params)
		}

		// 6. Raw key fallback
		return applyParams(key, params)
	}

	return { t }
}

function applyParams(text: string, params?: TKatluxI18nParams): string {
	if (!params) return text
	let result = text
	for (const [pKey, pValue] of Object.entries(params)) {
		result = result.replace(new RegExp(`\\{${pKey}\\}`, 'g'), String(pValue))
	}
	return result
}
