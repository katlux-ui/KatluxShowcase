import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'

export class CCookieCache extends ACacheProvider {
	private static instance: CCookieCache | null = null

	public static getInstance(): CCookieCache {
		if (!this.instance) {
			this.instance = new CCookieCache()
		}
		return this.instance
	}

	public type = 'Cookie'

	private constructor() {
		super()
	}

	async getKeyList(nuxtApp?: any): Promise<Array<string>> {
		const prefix = 'cache:'
		let cookieStr = ''

		if (import.meta.client) {
			cookieStr = document.cookie
		} else if (nuxtApp) {
			// Extract from H3Event or SSR Context
			const headers = (nuxtApp as any).node?.req?.headers || (nuxtApp as any).ssrContext?.event?.node?.req?.headers
			cookieStr = headers?.['cookie'] || ''
		}

		if (!cookieStr) return []

		const keys: string[] = []
		const cookies = cookieStr.split(';')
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

	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
		const prefixedKey = 'cache:' + key
		let cookieValue: string | null = null

		if (import.meta.client) {
			const name = prefixedKey + '='
			const ca = document.cookie.split(';')
			for (let i = 0; i < ca.length; i++) {
				let c = ca[i].trim()
				if (c.indexOf(name) === 0) {
					cookieValue = c.substring(name.length, c.length)
					break
				}
			}
		} else if (nuxtApp) {
			const headers = (nuxtApp as any).node?.req?.headers || (nuxtApp as any).ssrContext?.event?.node?.req?.headers
			const cookieStr = headers?.['cookie'] || ''
			const name = prefixedKey + '='
			const ca = cookieStr.split(';')
			for (let i = 0; i < ca.length; i++) {
				let c = ca[i].trim()
				if (c.indexOf(name) === 0) {
					cookieValue = c.substring(name.length, c.length)
					break
				}
			}
		}

		if (!cookieValue) return null

		try {
			const val = JSON.parse(decodeURIComponent(cookieValue)) as ICacheEntry<T>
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

		const cookieValue = encodeURIComponent(JSON.stringify(entry))
		const maxAge = Math.floor(lifetime / 1000)
		const expires = new Date(Date.now() + lifetime).toUTCString()
		const cookieStr = `${prefixedKey}=${cookieValue}; Max-Age=${maxAge}; Path=/; SameSite=Lax${import.meta.server ? '; HttpOnly' : ''}`

		if (import.meta.client) {
			document.cookie = cookieStr
		} else if (nuxtApp) {
			const res = (nuxtApp as any).node?.res || (nuxtApp as any).ssrContext?.event?.node?.res
			if (res) {
				const existing = res.getHeader('Set-Cookie')
				if (!existing) {
					res.setHeader('Set-Cookie', cookieStr)
				} else if (Array.isArray(existing)) {
					res.setHeader('Set-Cookie', [...existing, cookieStr])
				} else {
					res.setHeader('Set-Cookie', [existing as string, cookieStr])
				}
			}
		}
	}

	async remove(key: string, nuxtApp?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		const cookieStr = `${prefixedKey}=; Max-Age=0; Path=/; SameSite=Lax${import.meta.server ? '; HttpOnly' : ''}`

		if (import.meta.client) {
			document.cookie = cookieStr
		} else if (nuxtApp) {
			const res = (nuxtApp as any).node?.res || (nuxtApp as any).ssrContext?.event?.node?.res
			if (res) {
				const existing = res.getHeader('Set-Cookie')
				if (!existing) {
					res.setHeader('Set-Cookie', cookieStr)
				} else if (Array.isArray(existing)) {
					res.setHeader('Set-Cookie', [...existing, cookieStr])
				} else {
					res.setHeader('Set-Cookie', [existing as string, cookieStr])
				}
			}
		}
	}

	async getRemainingTime(key: string, nuxtApp?: any): Promise<number | null> {
		const prefixedKey = 'cache:' + key
		let cookieValue: string | null = null

		if (import.meta.client) {
			const name = prefixedKey + '='
			const ca = document.cookie.split(';')
			for (let i = 0; i < ca.length; i++) {
				let c = ca[i].trim()
				if (c.indexOf(name) === 0) {
					cookieValue = c.substring(name.length, c.length)
					break
				}
			}
		} else if (nuxtApp) {
			const headers = (nuxtApp as any).node?.req?.headers || (nuxtApp as any).ssrContext?.event?.node?.req?.headers
			const cookieStr = headers?.['cookie'] || ''
			const name = prefixedKey + '='
			const ca = cookieStr.split(';')
			for (let i = 0; i < ca.length; i++) {
				let c = ca[i].trim()
				if (c.indexOf(name) === 0) {
					cookieValue = c.substring(name.length, c.length)
					break
				}
			}
		}

		if (!cookieValue) return null

		try {
			const val = JSON.parse(decodeURIComponent(cookieValue)) as ICacheEntry<any>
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
			const prefix = 'cache:'
			const now = Date.now()
			const cookies = document.cookie.split(';')
			for (let i = 0; i < cookies.length; i++) {
				const cookie = cookies[i].trim()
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
		}
	}
}
