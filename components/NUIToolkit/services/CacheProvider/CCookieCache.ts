import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { useCookie, useNuxtApp } from '#app'

export class CCookieCache extends ACacheProvider {
	public type = 'Cookie'

	async getKeyList(nuxtApp?: any): Promise<Array<string>> {
		const prefix = 'cache:'
		if (import.meta.client) {
			const keys: string[] = []
			const cookies = document.cookie.split(';')
			for (let i = 0; i < cookies.length; i++) {
				const cookie = cookies[i].trim()
				const eqPos = cookie.indexOf('=')
				if (eqPos > 0) {
					const name = decodeURIComponent(cookie.substring(0, eqPos))
					if (name.startsWith(prefix)) {
						keys.push(name.substring(prefix.length))
					}
				}
			}
			return keys
		}
		return []
	}

	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
		const prefixedKey = 'cache:' + key

		try {
			// Helper to get cookie using Nuxt context if available
			const getCookieValue = () => {
				const cookie = useCookie<ICacheEntry<T> | null>(prefixedKey)
				return cookie.value
			}

			// Try to use provided context, or fall back to global
			let val: ICacheEntry<T> | null | undefined
			if (nuxtApp) {
				val = await nuxtApp.runWithContext(getCookieValue) as ICacheEntry<T> | null
			} else {
				try {
					val = getCookieValue()
				} catch (e) {
					// Fallback if context is lost
					const app = tryGetNuxtApp()
					if (app) {
						val = await app.runWithContext(getCookieValue) as ICacheEntry<T> | null
					}
				}
			}

			if (val && val.timestamp && val.lifetime) {
				if (Date.now() - val.timestamp <= val.lifetime) {
					return val.data
				} else {
					// Expired
					await this.set(key, null as any, 0, nuxtApp)
				}
			}
			return null

		} catch (e) {
			return null
		}
	}

	async set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		try {
			const setCookieValue = () => {
				const cookie = useCookie<ICacheEntry<T> | null>(prefixedKey, {
					maxAge: Math.floor(lifetime / 1000),
					path: '/',
					sameSite: 'lax'
				})
				cookie.value = entry
			}

			if (nuxtApp) {
				nuxtApp.runWithContext(setCookieValue)
			} else {
				try {
					setCookieValue()
				} catch (e) {
					const app = tryGetNuxtApp()
					if (app) {
						app.runWithContext(setCookieValue)
					}
				}
			}
		} catch (e) {
			console.warn('CCookieCache set failed', e)
		}
	}

	async getRemainingTime(key: string, nuxtApp?: any): Promise<number | null> {
		const prefixedKey = 'cache:' + key

		try {
			const getCookieEntry = () => {
				const cookie = useCookie<ICacheEntry<any> | null>(prefixedKey)
				return cookie.value
			}

			let val: ICacheEntry<any> | null | undefined
			if (nuxtApp) {
				val = await nuxtApp.runWithContext(getCookieEntry)
			} else {
				try {
					val = getCookieEntry()
				} catch (e) {
					const app = tryGetNuxtApp()
					if (app) {
						val = await app.runWithContext(getCookieEntry)
					}
				}
			}

			if (val && val.timestamp && val.lifetime) {
				return Math.max(0, (val.timestamp + val.lifetime) - Date.now())
			}
			return null
		} catch (e) {
			return null
		}
	}

	async cleanupExpired(): Promise<void> {
		if (import.meta.client) {
			try {
				const prefix = 'cache:'
				const now = Date.now()

				const cookies = document.cookie.split(';')
				for (let i = 0; i < cookies.length; i++) {
					let cookie = cookies[i].trim()
					const eqPos = cookie.indexOf('=')
					if (eqPos > 0) {
						const name = decodeURIComponent(cookie.substring(0, eqPos))
						if (name.startsWith(prefix)) {
							const value = decodeURIComponent(cookie.substring(eqPos + 1))
							try {
								const entry: ICacheEntry<any> = JSON.parse(value)
								if (now - entry.timestamp > entry.lifetime) {
									document.cookie = `${encodeURIComponent(name)}=; max-age=0; path=/`
								}
							} catch (e) {
								document.cookie = `${encodeURIComponent(name)}=; max-age=0; path=/`
							}
						}
					}
				}
			} catch (e) {
				// Silent fail
			}
		}
	}
}

function tryGetNuxtApp() {
	try {
		return useNuxtApp()
	} catch (e) {
		return null
	}
}
