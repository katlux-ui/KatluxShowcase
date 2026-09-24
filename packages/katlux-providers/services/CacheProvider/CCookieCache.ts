import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'

let h3Module: any = null
async function getH3() {
	if (!h3Module) {
		h3Module = await import('h3')
	}
	return h3Module
}

export class CCookieCache extends ACacheProvider {
	private static instance: CCookieCache | null = null

	public static getInstance(): CCookieCache {
		if (!this.instance) {
			this.instance = new CCookieCache()
		}
		return this.instance
	}

	public type = 'Cookie'

	// Exposed constructor for testing & instantiation
	public constructor() {
		super()
	}

	private getCookieKey(key: string): string {
		return 'cache:' + encodeURIComponent(key)
	}

	private parseKeyFromCookieName(cookieName: string): string | null {
		const prefix = 'cache:'
		const decoded = decodeURIComponent(cookieName)
		if (decoded.startsWith(prefix)) {
			return decodeURIComponent(decoded.substring(prefix.length))
		}
		return null
	}

	private isClient(context?: any): boolean {
		const isExplicitServer = (typeof import.meta !== 'undefined' && import.meta.server) || !!context?.event || !!context?.ssrContext || !!context?.node
		return (typeof document !== 'undefined' && !isExplicitServer) || (typeof import.meta !== 'undefined' && !!import.meta.client && !isExplicitServer)
	}

	async getKeyList(context?: any): Promise<Array<string>> {
		if (this.isClient(context)) {
			const cookieStr = typeof document !== 'undefined' ? document.cookie : ''
			if (!cookieStr) return []
			const keys: string[] = []
			const cookies = cookieStr.split(';')
			for (let i = 0; i < cookies.length; i++) {
				const cookie = cookies[i].trim()
				const eqPos = cookie.indexOf('=')
				if (eqPos > 0) {
					const name = cookie.substring(0, eqPos)
					const parsedKey = this.parseKeyFromCookieName(name)
					if (parsedKey) {
						keys.push(parsedKey)
					}
				}
			}
			return keys
		} else if (context) {
			const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
			if (event) {
				const { parseCookies } = await getH3()
				const cookies = parseCookies(event)
				const keys: string[] = []
				for (const k of Object.keys(cookies)) {
					const parsedKey = this.parseKeyFromCookieName(k)
					if (parsedKey) keys.push(parsedKey)
				}
				return keys
			}
		}
		return []
	}

	async get<T>(key: string, context?: any): Promise<T | null> {
		const cookieKey = this.getCookieKey(key)
		let rawValue: string | null = null

		if (this.isClient(context)) {
			const namePrefix = cookieKey + '='
			const cookies = (typeof document !== 'undefined' ? document.cookie : '').split(';')
			for (let i = 0; i < cookies.length; i++) {
				const c = cookies[i].trim()
				if (c.indexOf(namePrefix) === 0) {
					rawValue = c.substring(namePrefix.length)
					break
				}
			}
		} else if (context) {
			const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
			if (event) {
				try {
					const { getCookie } = await getH3()
					rawValue = getCookie(event, cookieKey) ?? null
				} catch {
					rawValue = null
				}
			}
		}

		if (!rawValue) return null

		try {
			// In client, document.cookie returns URI-encoded string; decode it
			let decoded = rawValue
			try {
				decoded = decodeURIComponent(rawValue)
			} catch (err) {
				console.warn('[Katlux Cache] CCookieCache failed to decodeURIComponent for key: ' + key, err)
			}

			const val = JSON.parse(decoded) as ICacheEntry<T>
			if (val && val.timestamp && val.lifetime) {
				if (Date.now() - val.timestamp <= val.lifetime) {
					return val.data
				} else {
					// Expired
					await this.remove(key, context)
				}
			}
			return null
		} catch (e) {
			console.warn('[Katlux Cache] CCookieCache parse error for key: ' + key, e)
			return null
		}
	}

	async set<T>(key: string, data: T, lifetime: number, context?: any): Promise<void> {
		const cookieKey = this.getCookieKey(key)
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		const serialized = JSON.stringify(entry)
		const cookieValue = encodeURIComponent(serialized)

		// Browser limit is 4096 bytes per cookie including name, value, and attributes
		if (cookieKey.length + cookieValue.length > 4000) {
			console.warn(`[CCookieCache] Payload for key "${key}" exceeds cookie size limit (${cookieKey.length + cookieValue.length} bytes encoded). Skipping cookie write.`)
			return
		}

		const maxAge = Math.floor(lifetime / 1000)

		if (this.isClient(context)) {
			if (typeof document !== 'undefined') {
				document.cookie = `${cookieKey}=${cookieValue}; Max-Age=${maxAge}; Path=/; SameSite=Lax`
			}
		} else if (context) {
			const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
			if (event) {
				try {
					const { setCookie } = await getH3()
					setCookie(event, cookieKey, serialized, {
						maxAge,
						path: '/',
						sameSite: 'lax',
						httpOnly: true
					})
				} catch {
					// Silent in test or non-standard server environments
				}
			}
		}
	}

	async remove(key: string, context?: any): Promise<void> {
		const cookieKey = this.getCookieKey(key)

		if (this.isClient(context)) {
			if (typeof document !== 'undefined') {
				document.cookie = `${cookieKey}=; Max-Age=0; Path=/; SameSite=Lax`
			}
		} else if (context) {
			const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
			if (event) {
				try {
					const { deleteCookie } = await getH3()
					deleteCookie(event, cookieKey, { path: '/', sameSite: 'lax', httpOnly: true })
				} catch {
					// Silent in test or non-standard server environments
				}
			}
		}
	}

	async removeByPrefix(prefix: string, context?: any): Promise<void> {
		const keys = await this.getKeyList(context)
		for (const k of keys) {
			if (k.startsWith(prefix)) {
				await this.remove(k, context)
			}
		}
	}

	async getRemainingTime(key: string, context?: any): Promise<number | null> {
		const cookieKey = this.getCookieKey(key)
		let rawValue: string | null = null

		if (this.isClient(context)) {
			const namePrefix = cookieKey + '='
			const cookies = (typeof document !== 'undefined' ? document.cookie : '').split(';')
			for (let i = 0; i < cookies.length; i++) {
				const c = cookies[i].trim()
				if (c.indexOf(namePrefix) === 0) {
					rawValue = c.substring(namePrefix.length)
					break
				}
			}
		} else if (context) {
			const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
			if (event) {
				try {
					const { getCookie } = await getH3()
					rawValue = getCookie(event, cookieKey) ?? null
				} catch {
					rawValue = null
				}
			}
		}

		if (!rawValue) return null

		try {
			let decoded = rawValue
			try {
				decoded = decodeURIComponent(rawValue)
			} catch (err) {
				console.warn('[Katlux Cache] CCookieCache failed to decodeURIComponent in getRemainingTime for key: ' + key, err)
			}

			const val = JSON.parse(decoded) as ICacheEntry<any>
			if (val && val.timestamp && val.lifetime) {
				return Math.max(0, (val.timestamp + val.lifetime) - Date.now())
			}
			return null
		} catch (e) {
			console.warn('[Katlux Cache] CCookieCache getRemainingTime error for key: ' + key, e)
			return null
		}
	}

	async cleanupExpired(): Promise<void> {
		if (this.isClient() && typeof document !== 'undefined') {
			const now = Date.now()
			const cookies = document.cookie.split(';')
			for (let i = 0; i < cookies.length; i++) {
				const cookie = cookies[i].trim()
				const eqPos = cookie.indexOf('=')
				if (eqPos > 0) {
					const name = cookie.substring(0, eqPos)
					const parsedKey = this.parseKeyFromCookieName(name)
					if (parsedKey) {
						const rawValue = cookie.substring(eqPos + 1)
						try {
							const val: ICacheEntry<any> = JSON.parse(decodeURIComponent(rawValue))
							if (now - val.timestamp > val.lifetime) {
								document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax`
							}
						} catch (err) {
							console.warn('[Katlux Cache] CCookieCache error during cleanupExpired parsing: ' + name, err)
							document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax`
						}
					}
				}
			}
		}
	}
}
