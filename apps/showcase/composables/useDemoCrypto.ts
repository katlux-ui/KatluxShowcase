import {
	generateEphemeralTenantKey,
	getDemoCryptoConfig,
	type IDemoCryptoConfig,
} from '~/config/demoCrypto'

/**
 * Module-scoped ephemeral key cached strictly in browser memory.
 * Never populated during SSR so zero keys enter SSR HTML or `__NUXT_DATA__`.
 */
let _ephemeralClientKey: string | null = null

/**
 * Client-only composable for showcase encryption demos.
 *
 * SECURITY NOTICE:
 * - `getClientKey()` and `createEphemeralKey()` throw if invoked during SSR (`typeof window === 'undefined'`).
 * - In-memory demo keys are strictly for interactive showcase demonstrations and must NEVER
 *   be used in production applications. Production apps should resolve keys per session via
 *   authenticated APIs, KMS, or secure key agreement.
 */
export function useDemoCrypto() {
	const assertClientContext = (caller: string) => {
		if (typeof window === 'undefined') {
			throw new Error(`[useDemoCrypto] ${caller}() must only be called in the browser client context, never during SSR.`)
		}
	}

	/**
	 * Returns a lazily generated, session-scoped ephemeral key held strictly in browser memory.
	 */
	const getClientKey = (): string => {
		assertClientContext('getClientKey')
		if (!_ephemeralClientKey) {
			_ephemeralClientKey = generateEphemeralTenantKey()
		}
		return _ephemeralClientKey
	}

	/**
	 * Generates a fresh 32-character hex ephemeral key strictly on the client.
	 */
	const createEphemeralKey = (): string => {
		assertClientContext('createEphemeralKey')
		return generateEphemeralTenantKey()
	}

	/**
	 * Returns the shared demo passphrase used exclusively by the `/api/encryptedDataList`
	 * stateless server-side blind-indexing demo endpoint.
	 */
	const getServerDemoKey = (): string => {
		return getDemoCryptoConfig().serverPassphrase
	}

	/**
	 * Returns the centralized demo crypto configuration.
	 */
	const getDemoConfig = (): IDemoCryptoConfig => {
		return getDemoCryptoConfig()
	}

	/**
	 * Clears the cached in-memory client key (primarily for testing and key rotation demos).
	 */
	const resetClientKey = (): void => {
		_ephemeralClientKey = null
	}

	return {
		getClientKey,
		createEphemeralKey,
		getServerDemoKey,
		getDemoConfig,
		resetClientKey,
	}
}

