import { ref, type Ref } from 'vue'
import { ECacheStrategy } from '../types';
import type { IDataProviderOptions } from '../types';
import { RequestProvider } from '../RequestProvider/RequestProvider';

export abstract class AAPIDataProvider {

	apiUrl: Ref<string> = ref("")
	cacheStrategy: Ref<ECacheStrategy | null> = ref(null)
	cacheLifetime: Ref<number> = ref(0)
	requestProvider: RequestProvider = new RequestProvider()

	// Static registry for auto-registration pattern
	private static pendingProviders: Array<{ provider: AAPIDataProvider, url: string, promise: Promise<void> }> = []
	private static isFinalized = false
	private static hasSSRProvider = false

	constructor(options?: IDataProviderOptions) {
		if (options?.cacheStrategy) this.cacheStrategy.value = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime.value = options.cacheLifetime
	}

	/**
	 * Register a provider for initialization
	 * Called internally by setAPIUrl implementations
	 */
	public static registerProvider(provider: AAPIDataProvider, url: string, promise: Promise<void>, hasSSR: boolean = false): void {
		if (!this.isFinalized) {
			this.pendingProviders.push({ provider, url, promise })
			if (hasSSR) {
				this.hasSSRProvider = true
			}
		}
	}

	/**
	 * Finalize all pending providers with proper SSR/client handling
	 * Call this once at the end of component setup
	 */
	static async finalize(): Promise<void> {
		this.isFinalized = true

		// Always await all promises to ensure consistent state
		// The promises themselves handle SSR vs non-SSR behavior
		await Promise.all(this.pendingProviders.map(p => p.promise))

		// Clear registry for next component
		this.pendingProviders = []
		this.isFinalized = false
		this.hasSSRProvider = false
	}

	abstract setAPIUrl(url: string): Promise<void>
}

