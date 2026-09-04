import { RequestProviderRegistry } from '@katlux/providers'
import type { RequestProvider } from '@katlux/providers'

/**
 * useUnregisterProvider
 *
 * Explicitly removes a RequestProvider from the RequestProviderRegistry.
 * After this call the provider will no longer receive auto-refresh signals
 * from mutation notifications.
 *
 * Use cases:
 *  1. Mid-lifecycle opt-out — stop receiving refreshes without waiting for unmount
 *  2. <keep-alive> deactivation — opt-out while hidden, re-register on activation
 *  3. Module-scoped providers — explicit cleanup outside component lifecycle
 *
 * Example with <keep-alive>:
 *   const provider = useRequestProvider(myProvider, ['invoices'])
 *
 *   onDeactivated(() => useUnregisterProvider(provider))   // stop while hidden
 *   onActivated(()   => RequestProviderRegistry.register(provider, ['invoices'])) // re-register
 *
 * Example on manual logout:
 *   RequestProviderRegistry.clear()  // clears all — use instead of individual calls
 *
 * @param provider  The RequestProvider instance to unregister
 */
export function useUnregisterProvider(provider: RequestProvider): void {
	RequestProviderRegistry.unregister(provider)
}
