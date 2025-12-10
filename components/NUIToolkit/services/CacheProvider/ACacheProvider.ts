export abstract class ACacheProvider {
	public cacheKey: string
	constructor(cacheKey: string) {
		this.cacheKey = cacheKey
		// Cleanup expired entries on initialization
		this.cleanupExpired()
	}
	abstract get<T>(key: string, nuxtApp?: any): Promise<T | null>
	abstract set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void>
	abstract cleanupExpired(): Promise<void>

	protected getPrefixedKey(key: string): string {
		return `${this.cacheKey}:${key}`
	}
}
