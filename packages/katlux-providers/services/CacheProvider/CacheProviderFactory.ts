import { ECacheStrategy } from '../types'
import type { ACacheProvider } from './ACacheProvider'

export type CacheDriverLoader = () => Promise<{ getInstance: () => ACacheProvider }>

export class CacheProviderFactory {
	private static instanceCache: Map<string, ACacheProvider> = new Map()
	private static customDrivers: Map<string, CacheDriverLoader | { getInstance: () => ACacheProvider }> = new Map()

	private static readonly defaultLoaders: Record<string, () => Promise<{ getInstance: () => ACacheProvider }>> = {
		[ECacheStrategy.Application]:    () => import('./CApplicationCache').then(m => m.CApplicationCache),
		[ECacheStrategy.ServerSession]:  () => import('./CServerSessionCache').then(m => m.CServerSessionCache),
		[ECacheStrategy.BrowserSession]: () => import('./CBrowserSessionCache').then(m => m.CBrowserSessionCache),
		[ECacheStrategy.Memory]:         () => import('./CMemoryCache').then(m => m.CMemoryCache),
		[ECacheStrategy.LocalStorage]:   () => import('./CLocalStorageCache').then(m => m.CLocalStorageCache),
		[ECacheStrategy.IndexedDB]:      () => import('./CIndexedDBCache').then(m => m.CIndexedDBCache),
		[ECacheStrategy.Cookie]:         () => import('./CCookieCache').then(m => m.CCookieCache),
	}

	/**
	 * Register a custom or pre-loaded cache provider driver
	 */
	static registerDriver(strategy: string, loaderOrClass: CacheDriverLoader | { getInstance: () => ACacheProvider }): void {
		this.customDrivers.set(strategy, loaderOrClass)
	}

	/**
	 * Asynchronously load and return the cache provider singleton for a strategy.
	 */
	static async getProvider(strategy: ECacheStrategy | string): Promise<ACacheProvider | null> {
		if (!strategy) return null

		// Check singleton instance cache
		const existing = this.instanceCache.get(strategy)
		if (existing) return existing

		// Check custom driver registration
		const custom = this.customDrivers.get(strategy)
		if (custom) {
			if (typeof (custom as any).getInstance === 'function') {
				const instance = (custom as { getInstance: () => ACacheProvider }).getInstance()
				this.instanceCache.set(strategy, instance)
				return instance
			}
			const loaded = await (custom as CacheDriverLoader)()
			const instance = loaded.getInstance()
			this.instanceCache.set(strategy, instance)
			return instance
		}

		// Load default driver dynamically
		const loader = this.defaultLoaders[strategy]
		if (loader) {
			const mod = await loader()
			const instance = mod.getInstance()
			this.instanceCache.set(strategy, instance)
			return instance
		}

		return null
	}

	/**
	 * Synchronously returns the cache provider if it was already loaded/instantiated,
	 * or undefined otherwise.
	 */
	static getProviderSync(strategy: ECacheStrategy | string): ACacheProvider | undefined {
		return this.instanceCache.get(strategy)
	}

	/**
	 * Clear cached singleton instances (useful for testing or cache resets)
	 */
	static clearInstances(): void {
		this.instanceCache.clear()
	}
}
