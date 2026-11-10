/**
 * Centralized Demo Cryptographic Configuration & Ephemeral Key Utilities
 *
 * (DEBT-022) Centralizes demo encryption keys, passphrases, and key derivation parameters
 * across the showcase application.
 *
 * SECURITY NOTICE:
 * All constants in this file are strictly intended for local showcase demos and documentation.
 * Never hardcode secret keys or passphrases in production client bundles or source files.
 * In production environments, retrieve secrets dynamically from secure runtime configuration
 * (e.g., Nuxt runtimeConfig, environment variables, KMS, or authenticated sessions).
 */

export const DEMO_CLIENT_PASSPHRASE = 'katlux-client-secret-passphrase-32ch'
export const DEMO_SERVER_PASSPHRASE = 'katlux-demo-aes-256-secret-passphrase'
export const DEMO_HMAC_KEY = 'katlux-demo-hmac-blind-index-key-32ch'
export const DEMO_LEGACY_CBC_PASSPHRASE = 'legacy-db-passphrase-32chars!'
export const DEMO_MACHINE_KEY = 'machine-generated-secret-key'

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
 * Returns the centralized demo encryption config.
 * Resolves against Nuxt runtimeConfig if available, falling back to defaults.
 */
export function getDemoCryptoConfig() {
	if (typeof globalThis !== 'undefined' && typeof (globalThis as any).useRuntimeConfig === 'function') {
		try {
			const config = (globalThis as any).useRuntimeConfig()
			if (config?.public?.demoCrypto) {
				return config.public.demoCrypto
			}
		} catch {
			// Fall through if called outside Nuxt context
		}
	}
	return {
		clientPassphrase: DEMO_CLIENT_PASSPHRASE,
		serverPassphrase: DEMO_SERVER_PASSPHRASE,
		hmacKey: DEMO_HMAC_KEY,
		legacyCbcPassphrase: DEMO_LEGACY_CBC_PASSPHRASE,
		machineKey: DEMO_MACHINE_KEY,
	}
}
