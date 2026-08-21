import { en, builtInLocales } from './locales'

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
	let nuxtApp: any = null
	try {
		if (typeof (globalThis as any).useNuxtApp === 'function') {
			nuxtApp = (globalThis as any).useNuxtApp()
		}
	} catch {
		// Ignore if outside Nuxt context
	}

	let appConfig: any = null
	try {
		if (typeof (globalThis as any).useAppConfig === 'function') {
			appConfig = (globalThis as any).useAppConfig()
		}
	} catch {
		// Ignore if outside Nuxt context
	}

	const toolkitConfig = appConfig?.katluxToolkit || {}
	const customTranslations = toolkitConfig.translations || {}

	const t = (key: string, params?: Record<string, any>): string => {
		// 1. Try consumer app's i18n ($t)
		if (nuxtApp && typeof nuxtApp.$t === 'function') {
			try {
				const res = nuxtApp.$t(key, params)
				if (res && res !== key) return res
			} catch {
				// Fallback on error
			}
		}

		// Determine current active locale
		const currentLocale = toolkitConfig.locale || nuxtApp?.i18n?.locale?.value || 'en'

		// 2. Check language-specific custom translations: appConfig.katluxToolkit.translations[locale][key]
		if (customTranslations[currentLocale] && typeof customTranslations[currentLocale] === 'object') {
			const langDict = customTranslations[currentLocale]
			if (langDict[key]) {
				return applyParams(langDict[key], params)
			}
		}

		// 3. Check flat custom translations: appConfig.katluxToolkit.translations[key]
		if (typeof customTranslations[key] === 'string') {
			return applyParams(customTranslations[key], params)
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

function applyParams(text: string, params?: Record<string, any>): string {
	if (!params) return text
	let result = text
	for (const [pKey, pValue] of Object.entries(params)) {
		result = result.replace(new RegExp(`\\{${pKey}\\}`, 'g'), String(pValue))
	}
	return result
}
