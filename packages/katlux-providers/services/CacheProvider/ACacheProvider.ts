export abstract class ACacheProvider {
	protected runInitialCleanup(providerName: string = this.constructor.name): void {
		try {
			Promise.resolve(this.cleanupExpired()).catch((e) => {
				console.warn(`[Katlux Cache] ${providerName} initialization cleanup failed`, e)
			})
		} catch (e) {
			console.warn(`[Katlux Cache] ${providerName} initialization cleanup failed`, e)
		}
	}

	abstract getKeyList(context?: unknown): Array<string> | Promise<Array<string>>
	abstract get<T>(key: string, context?: unknown): Promise<T | null>
	abstract set<T>(key: string, data: T, lifetime: number, context?: unknown): Promise<void>
	abstract remove(key: string, context?: unknown): Promise<void>
	abstract removeByPrefix(prefix: string, context?: unknown): Promise<void>
	abstract getRemainingTime(key: string, context?: unknown): Promise<number | null>
	abstract cleanupExpired(): Promise<void>
}
