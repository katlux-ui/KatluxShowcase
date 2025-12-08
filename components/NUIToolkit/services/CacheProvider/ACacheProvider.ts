export abstract class ACacheProvider {
	abstract get<T>(key: string, nuxtApp?: any): T | null
	abstract set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): void
}
