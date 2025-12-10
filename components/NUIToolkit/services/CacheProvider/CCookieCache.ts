import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { useNuxtApp } from '#app'

export class CCookieCache extends ACacheProvider {
	public type = 'Cookie'

	constructor(cacheKey: string) {
		super(cacheKey)
		if (import.meta.client) {
			try {
				const nuxtApp = useNuxtApp()
				const payloadData = nuxtApp.payload.data
				const prefix = this.cacheKey + ':'

				for (const key in payloadData) {
					if (key.startsWith(prefix)) {
						const value = payloadData[key]
						if (value && typeof value === 'object' && 'data' in value && 'timestamp' in value && 'lifetime' in value) {
							// Eagerly persist to Cookies
							try {
								this.setCookie(key, JSON.stringify(value), value.lifetime)
							} catch (e) {
								// Ignore errors (cookie size limit, etc.)
							}
						}
					}
				}
			} catch (e) {
				// Silent fail
			}
		}
	}

	private setCookie(name: string, value: string, maxAge: number): void {
		if (import.meta.client) {
			const maxAgeSeconds = Math.floor(maxAge / 1000)
			document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; max-age=${maxAgeSeconds}; path=/; SameSite=Lax`
		}
	}

	private getCookie(name: string): string | null {
		if (import.meta.client) {
			const nameEQ = encodeURIComponent(name) + '='
			const cookies = document.cookie.split(';')
			for (let i = 0; i < cookies.length; i++) {
				let cookie = cookies[i]
				while (cookie.charAt(0) === ' ') cookie = cookie.substring(1)
				if (cookie.indexOf(nameEQ) === 0) {
					return decodeURIComponent(cookie.substring(nameEQ.length))
				}
			}
		}
		return null
	}

	private deleteCookie(name: string): void {
		if (import.meta.client) {
			document.cookie = `${encodeURIComponent(name)}=; max-age=0; path=/`
		}
	}

	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
		const prefixedKey = this.getPrefixedKey(key)

		if (import.meta.client) {
			try {
				// 1. Check Cookies
				const stored = this.getCookie(prefixedKey)
				if (stored) {
					const entry: ICacheEntry<T> = JSON.parse(stored)
					if (Date.now() - entry.timestamp <= entry.lifetime) {
						return entry.data
					} else {
						this.deleteCookie(prefixedKey)
					}
				}

				// 2. Check SSR Payload (Hydration)
				const app = nuxtApp || useNuxtApp()
				const payloadEntry = app.payload.data[prefixedKey] as ICacheEntry<T>

				if (payloadEntry) {
					// Validate lifetime even for payload (though usually fresh)
					if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
						// Save to Cookie for future use
						this.setCookie(prefixedKey, JSON.stringify(payloadEntry), payloadEntry.lifetime)
						return payloadEntry.data
					}
				}

				return null

			} catch (e) {
				return null
			}
		}

		// Server: Check SSR Payload (Request Scoped Reuse)
		if (import.meta.server) {
			const app = nuxtApp || useNuxtApp()
			const payloadEntry = app.payload.data[prefixedKey] as ICacheEntry<T>

			if (payloadEntry) {
				if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
					return payloadEntry.data
				}
			}
		}

		return null
	}

	async set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void> {
		const prefixedKey = this.getPrefixedKey(key)
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		if (import.meta.server) {
			// Write to Payload for hydration
			const app = nuxtApp || useNuxtApp()
			app.payload.data[prefixedKey] = entry
		}

		if (import.meta.client) {
			try {
				this.setCookie(prefixedKey, JSON.stringify(entry), lifetime)
			} catch (e) {
				// Cookie size exceeded or other error
				console.warn('Failed to write to cookie', e)
			}
		}
	}

	async cleanupExpired(): Promise<void> {
		if (import.meta.client) {
			try {
				const prefix = `${this.cacheKey}:`
				const now = Date.now()
				const cookiesToDelete: string[] = []

				// Parse all cookies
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
									cookiesToDelete.push(name)
								}
							} catch (e) {
								// Invalid entry, remove it
								cookiesToDelete.push(name)
							}
						}
					}
				}

				for (const name of cookiesToDelete) {
					this.deleteCookie(name)
				}
			} catch (e) {
				// Silent fail
			}
		}
	}
}
