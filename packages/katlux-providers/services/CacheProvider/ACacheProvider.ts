export abstract class ACacheProvider {
	constructor() {
		// Cleanup expired entries on initialization
		this.cleanupExpired()
	}
	abstract getKeyList(nuxtApp?: any): Array<string> | Promise<Array<string>>
	abstract get<T>(key: string, nuxtApp?: any): Promise<T | null>
	abstract set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void>
	abstract remove(key: string, nuxtApp?: any): Promise<void>
	abstract removeByPrefix(prefix: string, nuxtApp?: any): Promise<void>
	abstract getRemainingTime(key: string, nuxtApp?: any): Promise<number | null>
	abstract cleanupExpired(): Promise<void>
}
