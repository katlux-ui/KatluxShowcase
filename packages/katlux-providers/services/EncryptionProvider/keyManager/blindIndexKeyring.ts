import type { IBlindIndexKeyring, IBlindIndexOptions } from '../types'
import { isForbiddenKeyringKid, lookupKeyringEntry, getKeyringKids } from '../cryptoUtils'
import { normalizeFilterValue } from '../../utils/normalization'
import { computeBlindIndex } from './keySignatures'

/**
 * Validates the structural integrity and lifecycle rules of a blind-index keyring.
 *
 * Enforcement rules:
 * - Keyring must be an object with string `activeKid` and `keys` dictionary.
 * - Exactly one key in `keys` must have `status: 'active'`.
 * - The active key's key ID must strictly match `activeKid`.
 * - Every key must possess a valid HMAC `CryptoKey` instance.
 *
 * Throws `ERR_BIDX_KEYRING_INVALID` on any violation.
 */
export function validateBlindIndexKeyring(keyring: IBlindIndexKeyring): void {
	if (!keyring || typeof keyring !== 'object') {
		throw new Error('[CKeyManager] ERR_BIDX_KEYRING_INVALID: Keyring must be a valid object.')
	}
	if (!keyring.activeKid || typeof keyring.activeKid !== 'string' || isForbiddenKeyringKid(keyring.activeKid)) {
		throw new Error('[CKeyManager] ERR_BIDX_KEYRING_INVALID: Keyring must define a non-empty, safe activeKid string.')
	}
	if (!keyring.keys || typeof keyring.keys !== 'object' || Array.isArray(keyring.keys)) {
		throw new Error('[CKeyManager] ERR_BIDX_KEYRING_INVALID: Keyring keys must be a dictionary object.')
	}

	if (!lookupKeyringEntry(keyring.keys, keyring.activeKid)) {
		throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: activeKid "${keyring.activeKid}" does not exist in keys dictionary.`)
	}

	const entries = Object.entries(keyring.keys)
	const activeEntries = entries.filter(([, v]) => v && v.status === 'active')

	if (activeEntries.length !== 1) {
		throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: Keyring must have exactly one active key (found ${activeEntries.length}).`)
	}

	if (activeEntries[0][0] !== keyring.activeKid) {
		throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: Active key id "${activeEntries[0][0]}" does not match activeKid "${keyring.activeKid}".`)
	}

	for (const [kid, entry] of entries) {
		if (!kid || typeof kid !== 'string' || !kid.trim() || isForbiddenKeyringKid(kid)) {
			throw new Error('[CKeyManager] ERR_BIDX_KEYRING_INVALID: Keyring key identifier must be a non-empty, safe string.')
		}
		if (!entry || typeof entry !== 'object') {
			throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: Key entry "${kid}" must be an object.`)
		}
		if (entry.status !== 'active' && entry.status !== 'search-only' && entry.status !== 'retired') {
			throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: Key "${kid}" has invalid status "${String((entry as { status?: unknown }).status)}". Must be 'active', 'search-only', or 'retired'.`)
		}
		if (!entry.key || !entry.key.algorithm || entry.key.algorithm.name !== 'HMAC') {
			throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: Key "${kid}" must be a valid HMAC CryptoKey.`)
		}
	}
}

/**
 * Computes multi-token blind index candidates for search queries across key rotation lifecycles.
 *
 * Generates candidate tokens using the currently `active` key and all `search-only` keys.
 * Normalization (Unicode NFKC -> trim -> lowercase) is 100% identical to write-time tokens.
 * Returns a de-duplicated array of tokens with the active key's token first.
 * Returns an empty array `[]` for null/empty inputs.
 *
 * @param value - Search term string or primitive
 * @param keyring - Validated multi-KID blind index keyring
 */
export async function computeMultiBlindIndex(
	value: unknown,
	keyring: IBlindIndexKeyring,
	options?: IBlindIndexOptions
): Promise<string[]> {
	if (value === null || value === undefined) return []
	const normalized = normalizeFilterValue(value, options)
	if (!normalized) return []

	validateBlindIndexKeyring(keyring)

	// 1. Compute active key token first
	const activeEntry = lookupKeyringEntry(keyring.keys, keyring.activeKid)!
	const activeToken = await computeBlindIndex(value, activeEntry.key, options)

	// 2. Compute search-only key tokens
	const searchOnlyKids = getKeyringKids(keyring.keys).filter(
		kid => lookupKeyringEntry(keyring.keys, kid)?.status === 'search-only'
	)

	const searchTokens = await Promise.all(
		searchOnlyKids.map(kid => computeBlindIndex(value, lookupKeyringEntry(keyring.keys, kid)!.key, options))
	)

	// 3. De-duplicate preserving active token first
	const seen = new Set<string>()
	const result: string[] = []

	if (activeToken) {
		seen.add(activeToken)
		result.push(activeToken)
	}

	for (const tok of searchTokens) {
		if (tok && !seen.has(tok)) {
			seen.add(tok)
			result.push(tok)
		}
	}

	return result
}

/**
 * Computes the write-time blind index token using exclusively the currently active key.
 *
 * Used by data ingestion and re-indexing jobs.
 *
 * @param value - Ingest value string or primitive
 * @param keyring - Validated multi-KID blind index keyring
 */
export async function computeWriteBlindIndex(
	value: unknown,
	keyring: IBlindIndexKeyring,
	options?: IBlindIndexOptions
): Promise<string> {
	if (value === null || value === undefined) return ''
	const normalized = normalizeFilterValue(value, options)
	if (!normalized) return ''

	validateBlindIndexKeyring(keyring)

	const activeEntry = lookupKeyringEntry(keyring.keys, keyring.activeKid)!
	return await computeBlindIndex(value, activeEntry.key, options)
}

