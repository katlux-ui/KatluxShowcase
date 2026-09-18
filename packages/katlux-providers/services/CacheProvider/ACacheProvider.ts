export abstract class ACacheProvider {
	constructor() {
		// Cleanup expired entries on initialization
		this.cleanupExpired()
	}
	abstract getKeyList(context?: any): Array<string> | Promise<Array<string>>
	abstract get<T>(key: string, context?: any): Promise<T | null>
	abstract set<T>(key: string, data: T, lifetime: number, context?: any): Promise<void>
	abstract remove(key: string, context?: any): Promise<void>
	abstract removeByPrefix(prefix: string, context?: any): Promise<void>
	abstract getRemainingTime(key: string, context?: any): Promise<number | null>
	abstract cleanupExpired(): Promise<void>
}
