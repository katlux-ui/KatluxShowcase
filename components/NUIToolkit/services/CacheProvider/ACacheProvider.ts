export abstract class ACacheProvider {
	public cacheKey: string
	constructor(cacheKey: string) {
		this.cacheKey = cacheKey
	}
	abstract get<T>(key: string, nuxtApp?: any): Promise<T | null>
	abstract set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void>

	protected getPrefixedKey(key: string): string {
		return `${this.cacheKey}:${key}`
	}
}
