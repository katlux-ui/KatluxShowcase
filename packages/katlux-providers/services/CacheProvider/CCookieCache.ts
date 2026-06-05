import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { getCookie, setCookie, deleteCookie, parseCookies } from 'h3'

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
			const event = (nuxtApp as any).ssrContext?.event
			if (event) {
				const cookies = parseCookies(event)
				return Object.keys(cookies).filter(k => k.startsWith(prefix)).map(k => k.substring(prefix.length))
			}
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
			const event = (nuxtApp as any).ssrContext?.event
			if (event) {
				// getCookie decodes URI-encoding; JSON.parse handles the rest
				cookieValue = getCookie(event, prefixedKey) ?? null
			}
		}

		if (!cookieValue) return null

		try {
			const val = JSON.parse(cookieValue) as ICacheEntry<T>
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

		const maxAge = Math.floor(lifetime / 1000)

		if (import.meta.client) {
			// Client: build cookie string manually (document.cookie API)
			const cookieValue = encodeURIComponent(JSON.stringify(entry))
			document.cookie = `${prefixedKey}=${cookieValue}; Max-Age=${maxAge}; Path=/; SameSite=Lax`
		} else if (nuxtApp) {
			// Server: use h3 setCookie — works on Node, Cloudflare Workers, Bun, Deno
			const event = (nuxtApp as any).ssrContext?.event
			if (event) {
				setCookie(event, prefixedKey, JSON.stringify(entry), {
					maxAge,
					path: '/',
					sameSite: 'lax',
					httpOnly: true
				})
			}
		}
	}

	async remove(key: string, nuxtApp?: any): Promise<void> {
		const prefixedKey = 'cache:' + key

		if (import.meta.client) {
			document.cookie = `${prefixedKey}=; Max-Age=0; Path=/; SameSite=Lax`
		} else if (nuxtApp) {
			const event = (nuxtApp as any).ssrContext?.event
			if (event) {
				deleteCookie(event, prefixedKey, { path: '/', sameSite: 'lax', httpOnly: true })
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
			const event = (nuxtApp as any).ssrContext?.event
			if (event) {
				cookieValue = getCookie(event, prefixedKey) ?? null
			}
		}

		if (!cookieValue) return null

		try {
			const val = JSON.parse(cookieValue) as ICacheEntry<any>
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
