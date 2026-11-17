import type { IBlindIndexKeyring } from '../types'

/**
 * Generates an HMAC-SHA256 CryptoKey for blind-index testing.
 */
export async function createHmacKey(secret = 'test-secret-key-material'): Promise<CryptoKey> {
	const enc = new TextEncoder().encode(secret)
	return crypto.subtle.importKey(
		'raw',
		enc,
		{ name: 'HMAC', hash: 'SHA-256' },
		true,
		['sign', 'verify']
	)
}

/**
 * Builds a rotated blind index keyring with v1 search-only and v2 active.
 */
export function createRotatedKeyring(keyV1: CryptoKey, keyV2: CryptoKey): IBlindIndexKeyring {
	return {
		activeKid: 'v2',
		keys: {
			v1: { key: keyV1, status: 'search-only' },
			v2: { key: keyV2, status: 'active' }
		}
	}
}

