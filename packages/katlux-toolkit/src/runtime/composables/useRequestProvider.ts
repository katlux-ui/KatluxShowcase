import { onUnmounted } from 'vue'
import { RequestProviderRegistry } from '@katlux/providers'
import type { RequestProvider } from '@katlux/providers'

/**
 * useRequestProvider
 *
 * Vue composable that registers a RequestProvider with the RequestProviderRegistry
 * and automatically unregisters it when the component is destroyed.
 *
 * Works correctly with <keep-alive>:
 *   - Component hidden (onDeactivated) → stays registered → still receives auto-refresh ✅
 *   - Component evicted (onUnmounted)  → unregistered → no leak ✅
 *   - Component destroyed normally     → unregistered ✅
 *
 * Usage:
 *   const invoiceProvider = useRequestProvider(
 *     new CAPIFlatServerDataProvider(),
 *     ['invoices', 'sales']
 *   )
 *
 * @param provider  The RequestProvider instance to register
 * @param tags      String tags linking this provider to mutations
 * @returns         The same provider instance (for chaining)
 */
export function useRequestProvider<T extends RequestProvider>(provider: T, tags: string[]): T {
	RequestProviderRegistry.register(provider, tags)

	onUnmounted(() => {
		RequestProviderRegistry.unregister(provider)
	})

	return provider
}
