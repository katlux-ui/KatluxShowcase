/**
 * types.ts — Framework-agnostic hydration and platform abstraction contracts.
 */

export interface ISSRHydrationAdapter {
	/**
	 * Retrieve pre-hydrated SSR state for a key. Returns null if not present.
	 */
	getSSRData<T>(key: string, context?: any): T | null

	/**
	 * Execute fetcher with SSR serialization/caching if in an SSR environment,
	 * or simply await fetcher() in standalone/client environments.
	 */
	fetchWithSSR<T>(key: string, fetcher: () => Promise<T>, context?: any): Promise<T | null>

	/**
	 * Invalidate or clear SSR cache for a key (e.g. after mutations).
	 */
	clearSSRData?(key: string, context?: any): void

	/**
	 * Extract SSR hydration payload dictionary (for cache initialization).
	 */
	getSSRPayload?(context?: any): Record<string, any> | null
}

export interface IPlatformRouter {
	getRoute(): { query: Record<string, any>; path?: string } | null
	getRouter(): any
	onReady?(cb: () => void): void
}
