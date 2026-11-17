/**
 * Centralized Demo Cryptographic Configuration & Ephemeral Key Utilities
 *
 * (BUG-079 / DEBT-022) Centralizes server-side mock demo keys and ephemeral client key generation.
 *
 * SECURITY NOTICE:
 * - Never place passphrases or symmetric secrets in Nuxt `runtimeConfig.public`, as public runtime
 *   config is serialized into `__NUXT_DATA__` in the SSR HTML payload of every page.
 * - Client-side browser demos must use `useDemoCrypto()` to lazily generate ephemeral in-memory keys
 *   strictly after client mount (never synchronously during SSR setup).
 * - In production applications, obtain keys dynamically from authenticated sessions, KMS,
 *   or server-only `runtimeConfig` / environment variables.
 */

export const DEMO_CLIENT_PASSPHRASE = 'katlux-client-secret-passphrase-32ch'
export const DEMO_SERVER_PASSPHRASE = 'katlux-demo-aes-256-secret-passphrase'
export const DEMO_HMAC_KEY = 'katlux-demo-hmac-blind-index-key-32ch'
export const DEMO_LEGACY_CBC_PASSPHRASE = 'legacy-db-passphrase-32chars!'
export const DEMO_MACHINE_KEY = 'machine-generated-secret-key'

export interface IDemoCryptoConfig {
	clientPassphrase: string
	serverPassphrase: string
	hmacKey: string
	legacyCbcPassphrase: string
	machineKey: string
}

/**
 * Generates an ephemeral cryptographic tenant key (32-character hex) for interactive sandbox sessions,
 * avoiding hardcoded tenant credentials in showcase source code.
 */
export function generateEphemeralTenantKey(): string {
	if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
		const bytes = new Uint8Array(16)
		crypto.getRandomValues(bytes)
		return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
	}
	return 'ephemeral-tenant-' + Math.random().toString(36).substring(2, 18)
}

/**
 * Returns the centralized demo encryption configuration for server-side mock endpoints and tests.
 * Never reads from `runtimeConfig.public` so secrets are never exposed in SSR HTML payloads.
 */
export function getDemoCryptoConfig(): IDemoCryptoConfig {
	return {
		clientPassphrase: DEMO_CLIENT_PASSPHRASE,
		serverPassphrase: DEMO_SERVER_PASSPHRASE,
		hmacKey: DEMO_HMAC_KEY,
		legacyCbcPassphrase: DEMO_LEGACY_CBC_PASSPHRASE,
		machineKey: DEMO_MACHINE_KEY,
	}
}
