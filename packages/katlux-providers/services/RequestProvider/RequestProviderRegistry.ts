import type { RequestProvider } from './RequestProvider'

interface IRegistryEntry {
	provider: RequestProvider
	tags: string[]
}

/**
 * RequestProviderRegistry
 *
 * Static singleton registry that maps RequestProvider instances to string tags.
 * When a mutation completes on any tagged provider, the registry automatically
 * calls refresh(true) on all GET-capable providers sharing any of those tags.
 *
 * Framework-agnostic — no Vue imports. Works in any JS environment.
 *
 * Usage:
 *   // Register (or use the useRequestProvider() Vue composable for auto-lifecycle)
 *   RequestProviderRegistry.register(myProvider, ['invoices', 'sales'])
 *
 *   // Unregister manually (or automatically via useRequestProvider onUnmounted)
 *   RequestProviderRegistry.unregister(myProvider)
 *
 *   // Manual targeted refresh
 *   await RequestProviderRegistry.refreshByTag('invoices', true)
 *
 *   // Called internally by RequestProvider after a successful non-GET request
 *   await RequestProviderRegistry.notifyMutation(['invoices'])
 */
export class RequestProviderRegistry {
	private static entries: IRegistryEntry[] = []

	/**
	 * Register a provider with one or more tags.
	 * If the provider is already registered, its tags are updated.
	 * In SSR (Node.js), registration is skipped to prevent process-global memory leaks
	 * and cross-user multi-tenant invalidation.
	 */
	static register(provider: RequestProvider, tags: string[]): void {
		if (typeof window === 'undefined') return

		const existing = this.entries.find(e => e.provider === provider)
		if (existing) {
			existing.tags = tags
		} else {
			this.entries.push({ provider, tags })
		}
	}

	/**
	 * Unregister a provider from the registry.
	 * After this, the provider will no longer receive auto-refresh signals.
	 */
	static unregister(provider: RequestProvider): void {
		this.entries = this.entries.filter(e => e.provider !== provider)
	}

	/**
	 * Manually refresh all providers matching a specific tag.
	 */
	static async refreshByTag(tag: string, hardRefresh: boolean = true): Promise<void> {
		const matched = this.entries.filter(e => e.tags.includes(tag))
		await Promise.allSettled(matched.map(e => e.provider.refresh(hardRefresh)))
	}

	/**
	 * Called internally by RequestProvider (after non-GET success) and by
	 * RequestQueue (after flush with at least one success).
	 *
	 * Finds all registered providers sharing any of the succeeded tags and
	 * calls refresh(true) once per unique provider (deduplication built in).
	 */
	static async notifyMutation(succeededTags: string[]): Promise<void> {
		if (!succeededTags.length) return

		const toRefresh = new Set<RequestProvider>()

		for (const entry of this.entries) {
			const hasSharedTag = entry.tags.some(t => succeededTags.includes(t))
			if (hasSharedTag) {
				toRefresh.add(entry.provider)
			}
		}

		// Use allSettled so one failing provider does not bubble unhandled rejections
		const results = await Promise.allSettled([...toRefresh].map(p => p.refresh(true)))
		for (const res of results) {
			if (res.status === 'rejected') {
				console.warn('[RequestProviderRegistry] Provider refresh failed during mutation notification:', res.reason)
			}
		}
	}

	/**
	 * Returns a copy of all registry entries.
	 * Useful for debugging and testing.
	 */
	static getEntries(): IRegistryEntry[] {
		return [...this.entries]
	}

	/**
	 * Clears the entire registry.
	 * Use on app teardown (e.g., logout) or in tests.
	 */
	static clear(): void {
		this.entries = []
	}
}
