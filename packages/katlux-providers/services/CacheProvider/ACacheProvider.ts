export abstract class ACacheProvider {
	constructor() {
		// Cleanup expired entries on initialization
		this.cleanupExpired()
	}
	abstract getKeyList(context?: unknown): Array<string> | Promise<Array<string>>
	abstract get<T>(key: string, context?: unknown): Promise<T | null>
	abstract set<T>(key: string, data: T, lifetime: number, context?: unknown): Promise<void>
	abstract remove(key: string, context?: unknown): Promise<void>
	abstract removeByPrefix(prefix: string, context?: unknown): Promise<void>
	abstract getRemainingTime(key: string, context?: unknown): Promise<number | null>
	abstract cleanupExpired(): Promise<void>
}
