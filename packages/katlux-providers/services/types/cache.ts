export enum ECacheStrategy {
	Application    = 'Application',
	ServerSession  = 'ServerSession',
	BrowserSession = 'BrowserSession',
	Memory         = 'Memory',
	LocalStorage   = 'LocalStorage',
	IndexedDB      = 'IndexedDB',
	Cookie         = 'Cookie'
}

export interface ICacheEntry<T> {
	data: T
	timestamp: number
	lifetime: number
	lastAccessed?: number
	accessCount?: number
}

export interface ICacheQuotaOptions {
	maxEntries?: number
	maxSizeBytes?: number
	quotaThresholdRatio?: number
	fallbackToMemory?: boolean
	accessThrottleMs?: number
}

export interface ICookieCacheOptions {
	/** Default: 'lax'. */
	sameSite?: 'strict' | 'lax' | 'none'
	/**
	 * Adds the `Secure` flag. Default: auto-detected from the request protocol
	 * (https => true). Set explicitly to force it on or off.
	 */
	secure?: boolean
	/**
	 * Default: true. Only effective for cookies written on the server: browsers
	 * do not allow `document.cookie` to set HttpOnly, so client writes ignore it.
	 */
	httpOnly?: boolean
	/** Default: '/'. */
	path?: string
}
