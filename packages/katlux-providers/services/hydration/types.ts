/**
 * types.ts — Framework-agnostic hydration and platform abstraction contracts.
 */

export interface IPlatformApp {
	$i18n?: {
		locale?: string | { value?: string }
	}
	[key: string]: unknown
}

export interface IAppRouter {
	replace(options: { query: Record<string, unknown> }): void
}

export interface ISSRHydrationAdapter {
	/**
	 * Retrieve pre-hydrated SSR state for a key. Returns null if not present.
	 */
	getSSRData<T>(key: string, context?: unknown): T | null

	/**
	 * Execute fetcher with SSR serialization/caching if in an SSR environment,
	 * or simply await fetcher() in standalone/client environments.
	 */
	fetchWithSSR<T>(key: string, fetcher: () => Promise<T>, context?: unknown): Promise<T | null>

	/**
	 * Invalidate or clear SSR cache for a key (e.g. after mutations).
	 */
	clearSSRData?(key: string, context?: unknown): void

	/**
	 * Extract SSR hydration payload dictionary (for cache initialization).
	 */
	getSSRPayload?(context?: unknown): Record<string, unknown> | null
}

export interface IPlatformRouter {
	getRoute(): { query: Record<string, unknown>; path?: string } | null
	getRouter(): IAppRouter | unknown
	onReady?(cb: () => void): void
}
