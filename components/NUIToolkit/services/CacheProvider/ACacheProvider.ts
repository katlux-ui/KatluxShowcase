export abstract class ACacheProvider {
	abstract get<T>(key: string): T | null
	abstract set<T>(key: string, data: T, lifetime: number): void
}
