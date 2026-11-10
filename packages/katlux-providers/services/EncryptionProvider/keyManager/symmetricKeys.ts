import { getSubtleCrypto } from '../cryptoUtils'
import { toBase64, fromBase64 } from './encodingUtils'

/**
 * Generates a random AES CryptoKey suitable for AES-GCM or AES-CBC.
 *
 * E2EE Threat Model Note: Focuses on protecting GDPR/tenant data against database and
 * server-side leaks. Keys remain extractable by default to enable role-based key sharing,
 * wrapping, and transfer between authorized client sessions in multi-user SaaS apps.
 * Client-side malware/trojan protection is out of scope.
 */
export async function generateAESKey(
	length: 128 | 256 = 256,
	algorithm: 'AES-GCM' | 'AES-CBC' | 'AES-KW' = 'AES-GCM',
	extractable: boolean = true
): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	const usages: KeyUsage[] = algorithm === 'AES-KW' ? ['wrapKey', 'unwrapKey'] : ['encrypt', 'decrypt']
	return await subtle.generateKey(
		{ name: algorithm, length },
		extractable,
		usages
	)
}

/**
 * Exports an AES CryptoKey as a raw base64 string.
 */
export async function exportAESKey(key: CryptoKey): Promise<string> {
	const subtle = getSubtleCrypto()
	const raw = await subtle.exportKey('raw', key)
	try {
		return toBase64(raw)
	} finally {
		new Uint8Array(raw).fill(0)
	}
}

/**
 * Imports an AES CryptoKey from a raw base64 string.
 */
export async function importAESKey(
	base64: string,
	algorithm: 'AES-GCM' | 'AES-CBC' | 'AES-KW' = 'AES-GCM',
	extractable: boolean = false
): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	const rawBytes = fromBase64(base64)
	if (rawBytes.length !== 16 && rawBytes.length !== 24 && rawBytes.length !== 32) {
		rawBytes.fill(0)
		throw new Error(`[CKeyManager] Invalid AES key length: expected 16, 24, or 32 bytes (128, 192, or 256 bits), got ${rawBytes.length} bytes.`)
	}
	const usages: KeyUsage[] = algorithm === 'AES-KW' ? ['wrapKey', 'unwrapKey'] : ['encrypt', 'decrypt']
	try {
		return await subtle.importKey(
			'raw',
			rawBytes as BufferSource,
			{ name: algorithm },
			extractable,
			usages
		)
	} finally {
		rawBytes.fill(0)
	}
}

