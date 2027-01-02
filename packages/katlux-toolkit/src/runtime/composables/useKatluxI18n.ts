import { getCurrentInstance } from 'vue'
import { en, builtInLocales } from './locales'
import { getInjectedKatluxContext, getKatluxBridgeFn } from './useKatluxContext'
import type {
	IKatluxI18nAppConfigLike,
	IKatluxI18nNuxtAppLike,
	TKatluxI18nParams
} from '@katlux/toolkit/types'

export const defaultKatluxTranslations = en

/**
 * Resilient translation composable for Katlux Toolkit components.
 *
 * Lookup Order:
 * 1. Consumer app's i18n (`provideKatluxContext().i18n`, Nuxt `$t` / `$i18n.t`, or Vue `globalProperties.$t` / `$i18n.t`)
 * 2. config.katluxToolkit.translations[locale][key]
 * 3. config.katluxToolkit.translations[key]
 * 4. Built-in LTR locale dictionary (24 languages)
 * 5. Built-in default English dictionary
 * 6. Raw key string
 */
export function useKatluxI18n() {
	const injected = getInjectedKatluxContext()

	let nuxtApp: IKatluxI18nNuxtAppLike | null = null
	const useNuxtAppFn = getKatluxBridgeFn('useNuxtApp')
	if (useNuxtAppFn) {
		try {
			nuxtApp = useNuxtAppFn() as IKatluxI18nNuxtAppLike
		} catch {
			// Outside Nuxt context
		}
	}

	const globalProps = getCurrentInstance()?.appContext?.config?.globalProperties as IKatluxI18nNuxtAppLike | undefined

	let appConfig: IKatluxI18nAppConfigLike | null = null
	if (injected?.config) {
		appConfig = injected.config as IKatluxI18nAppConfigLike
	} else {
		const useAppConfigFn = getKatluxBridgeFn('useAppConfig')
		if (useAppConfigFn) {
			try {
				appConfig = useAppConfigFn() as IKatluxI18nAppConfigLike
			} catch {
				// Outside Nuxt context
			}
		}
	}

	const toolkitConfig = appConfig?.katluxToolkit || {}
	const customTranslations = toolkitConfig.translations || {}

	const t = (key: string, params?: TKatluxI18nParams): string => {
		// 1. Try consumer app's i18n (injected context -> Nuxt app -> Vue globalProperties)
		const translateFn = (injected?.i18n && typeof injected.i18n.t === 'function')
			? injected.i18n.t
			: (nuxtApp && typeof nuxtApp.$t === 'function')
				? nuxtApp.$t
				: (nuxtApp?.$i18n && typeof nuxtApp.$i18n.t === 'function')
					? nuxtApp.$i18n.t.bind(nuxtApp.$i18n)
					: (globalProps && typeof globalProps.$t === 'function')
						? globalProps.$t
						: (globalProps?.$i18n && typeof globalProps.$i18n.t === 'function')
							? globalProps.$i18n.t.bind(globalProps.$i18n)
							: null

		if (translateFn) {
			try {
				const res = translateFn(key, params)
				if (res && res !== key) return res
			} catch {
				// Fallback on error
			}
		}

		// Determine current active locale
		const rawLocale = injected?.i18n?.locale
			?? nuxtApp?.$i18n?.locale
			?? nuxtApp?.i18n?.locale
			?? globalProps?.$i18n?.locale
			?? globalProps?.i18n?.locale
		const i18nLocale = typeof rawLocale === 'string'
			? rawLocale
			: (rawLocale?.value ?? undefined)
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
