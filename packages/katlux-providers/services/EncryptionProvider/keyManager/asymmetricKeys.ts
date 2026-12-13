import type { IKeyPair } from '../types'
import { getSubtleCrypto } from '../cryptoUtils'
import { toBase64, fromBase64 } from './encodingUtils'

/**
 * Generates an RSA-OAEP public/private key pair (2048 or 4096 bits).
 */
export async function generateRSAKeyPair(
	bits: 2048 | 4096 = 4096,
	hash: 'SHA-256' | 'SHA-512' = 'SHA-256',
	extractable: boolean = false
): Promise<IKeyPair> {
	const subtle = getSubtleCrypto()
	const pair = (await subtle.generateKey(
		{
			name: 'RSA-OAEP',
			modulusLength: bits,
			publicExponent: new Uint8Array([1, 0, 1]),
			hash
		},
		extractable,
		['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
	)) as CryptoKeyPair

	return {
		publicKey: pair.publicKey,
		privateKey: pair.privateKey
	}
}

/**
 * Generates an ECDH public/private key pair for elliptic curve Diffie-Hellman.
 */
export async function generateECDHKeyPair(
	curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
	extractable: boolean = false
): Promise<IKeyPair> {
	const subtle = getSubtleCrypto()
	const pair = (await subtle.generateKey(
		{
			name: 'ECDH',
			namedCurve: curve
		},
		extractable,
		['deriveKey', 'deriveBits']
	)) as CryptoKeyPair

	return {
		publicKey: pair.publicKey,
		privateKey: pair.privateKey
	}
}

/**
 * Exports a public CryptoKey to a portable JsonWebKey (JWK).
 */
export async function exportPublicKey(key: CryptoKey): Promise<JsonWebKey> {
	const subtle = getSubtleCrypto()
	return await subtle.exportKey('jwk', key)
}

/**
 * Exports a private CryptoKey to a portable JsonWebKey (JWK).
 */
export async function exportPrivateKey(key: CryptoKey): Promise<JsonWebKey> {
	const subtle = getSubtleCrypto()
	return await subtle.exportKey('jwk', key)
}

/**
 * Imports a public key from a JsonWebKey (JWK).
 */
export async function importPublicKey(
	jwk: JsonWebKey,
	algorithm?: string | RsaHashedImportParams | EcKeyImportParams
): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	let importAlgorithm: AlgorithmIdentifier | RsaHashedImportParams | EcKeyImportParams
	let usages: KeyUsage[]

	const isEC = jwk.kty === 'EC' || (typeof algorithm === 'object' && algorithm?.name === 'ECDH') || algorithm === 'ECDH'

	if (isEC) {
		usages = [] // Web Crypto mandates empty key_ops for ECDH public keys
		importAlgorithm = !algorithm || algorithm === 'ECDH'
			? { name: 'ECDH', namedCurve: (jwk.crv || 'P-256') as string }
			: algorithm
	} else {
		usages = ['encrypt', 'wrapKey']
		if (!algorithm || algorithm === 'RSA-OAEP') {
			if (jwk.kty === 'RSA') {
				const hash = jwk.alg === 'RSA-OAEP-512' ? 'SHA-512' : 'SHA-256'
				importAlgorithm = { name: 'RSA-OAEP', hash }
			} else {
				throw new Error(`[CKeyManager] Unsupported JWK kty: ${jwk.kty}`)
			}
		} else {
			importAlgorithm = algorithm
		}
	}

	return await subtle.importKey('jwk', jwk, importAlgorithm, true, usages)
}

/**
 * Imports a private key from a JsonWebKey (JWK).
 */
export async function importPrivateKey(
	jwk: JsonWebKey,
	algorithm?: string | RsaHashedImportParams | EcKeyImportParams,
	extractable: boolean = false
): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	let importAlgorithm: AlgorithmIdentifier | RsaHashedImportParams | EcKeyImportParams
	let usages: KeyUsage[]

	const isEC = jwk.kty === 'EC' || (typeof algorithm === 'object' && algorithm?.name === 'ECDH') || algorithm === 'ECDH'

	if (isEC) {
		usages = ['deriveKey', 'deriveBits']
		importAlgorithm = !algorithm || algorithm === 'ECDH'
			? { name: 'ECDH', namedCurve: (jwk.crv || 'P-256') as string }
			: algorithm
	} else {
		usages = ['decrypt', 'unwrapKey']
		if (!algorithm || algorithm === 'RSA-OAEP') {
			if (jwk.kty === 'RSA') {
				const hash = jwk.alg === 'RSA-OAEP-512' ? 'SHA-512' : 'SHA-256'
				importAlgorithm = { name: 'RSA-OAEP', hash }
			} else {
				throw new Error(`[CKeyManager] Unsupported JWK kty: ${jwk.kty}`)
			}
		} else {
			importAlgorithm = algorithm
		}
	}

	return await subtle.importKey('jwk', jwk, importAlgorithm, extractable, usages)
}

/**
 * Imports a public key from a PEM (SPKI) or base64 SPKI string.
 */
export async function importPublicKeyFromPEM(
	pem: string,
	algorithm: 'RSA-OAEP' | 'ECDH' | 'ECDSA' = 'RSA-OAEP',
	curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
	hash: 'SHA-256' | 'SHA-512' = 'SHA-256'
): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	const cleaned = pem
		.replace(/-----BEGIN[ A-Z0-9_-]+-----/g, '')
		.replace(/-----END[ A-Z0-9_-]+-----/g, '')
		.replace(/\s+/g, '')
	const spkiBytes = fromBase64(cleaned)

	let importAlgorithm: RsaHashedImportParams | EcKeyImportParams
	let usages: KeyUsage[]

	if (algorithm === 'ECDH') {
		importAlgorithm = { name: 'ECDH', namedCurve: curve }
		usages = []
	} else if (algorithm === 'ECDSA') {
		importAlgorithm = { name: 'ECDSA', namedCurve: curve }
		usages = ['verify']
	} else {
		importAlgorithm = { name: 'RSA-OAEP', hash }
		usages = ['encrypt', 'wrapKey']
	}

	try {
		return await subtle.importKey('spki', spkiBytes as BufferSource, importAlgorithm, true, usages)
	} finally {
		spkiBytes.fill(0)
	}
}

/**
 * Imports an ECDSA public key from PEM (SPKI) or base64 SPKI string for signature verification.
 */
export async function importECDSAPublicKeyFromPEM(
	pem: string,
	curve: 'P-256' | 'P-384' | 'P-521' = 'P-256'
): Promise<CryptoKey> {
	return importPublicKeyFromPEM(pem, 'ECDSA', curve)
}

/**
 * Imports a private key from a PEM (PKCS#8) or base64 PKCS#8 string.
 */
export async function importPrivateKeyFromPEM(
	pem: string,
	algorithm: 'RSA-OAEP' | 'ECDH' | 'ECDSA' = 'RSA-OAEP',
	curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
	hash: 'SHA-256' | 'SHA-512' = 'SHA-256',
	extractable: boolean = false
): Promise<CryptoKey> {
	if (/BEGIN\s+(RSA|EC)\s+PRIVATE\s+KEY/i.test(pem)) {
		throw new Error(
			`[CKeyManager] Failed to import private key. The provided PEM appears to be in PKCS#1 or SEC1 format. ` +
			`Web Crypto requires PKCS#8 format. Convert your key using: ` +
			`openssl pkcs8 -topk8 -nocrypt -in private.pem -out private_pkcs8.pem.`
		)
	}

	const subtle = getSubtleCrypto()
	const cleaned = pem
		.replace(/-----BEGIN[ A-Z0-9_-]+-----/g, '')
		.replace(/-----END[ A-Z0-9_-]+-----/g, '')
		.replace(/\s+/g, '')
	const pkcs8Bytes = fromBase64(cleaned)

	let importAlgorithm: RsaHashedImportParams | EcKeyImportParams
	let usages: KeyUsage[]

	if (algorithm === 'ECDH') {
		importAlgorithm = { name: 'ECDH', namedCurve: curve }
		usages = ['deriveKey', 'deriveBits']
	} else if (algorithm === 'ECDSA') {
		importAlgorithm = { name: 'ECDSA', namedCurve: curve }
		usages = ['sign']
	} else {
		importAlgorithm = { name: 'RSA-OAEP', hash }
		usages = ['decrypt', 'unwrapKey']
	}

	try {
		return await subtle.importKey('pkcs8', pkcs8Bytes as BufferSource, importAlgorithm, extractable, usages)
	} finally {
		pkcs8Bytes.fill(0)
	}
}

/**
 * Imports an ECDSA private key from PEM (PKCS#8) or base64 PKCS#8 string for signing.
 */
export async function importECDSAPrivateKeyFromPEM(
	pem: string,
	curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
	extractable: boolean = false
): Promise<CryptoKey> {
	return importPrivateKeyFromPEM(pem, 'ECDSA', curve, 'SHA-256', extractable)
}

/**
 * Exports a public CryptoKey to a standard PEM (SPKI) string.
 */
export async function exportPublicKeyToPEM(key: CryptoKey): Promise<string> {
	const subtle = getSubtleCrypto()
	const spki = await subtle.exportKey('spki', key)
	let b64: string
	try {
		b64 = toBase64(spki)
	} finally {
		new Uint8Array(spki).fill(0)
	}
	const lines = b64.match(/.{1,64}/g) || [b64]
	return `-----BEGIN PUBLIC KEY-----\n${lines.join('\n')}\n-----END PUBLIC KEY-----`
}

/**
 * Exports a private CryptoKey to a standard PEM (PKCS#8) string.
 */
export async function exportPrivateKeyToPEM(key: CryptoKey): Promise<string> {
	const subtle = getSubtleCrypto()
	const pkcs8 = await subtle.exportKey('pkcs8', key)
	let b64: string
	try {
		b64 = toBase64(pkcs8)
	} finally {
		new Uint8Array(pkcs8).fill(0)
	}
	const lines = b64.match(/.{1,64}/g) || [b64]
	return `-----BEGIN PRIVATE KEY-----\n${lines.join('\n')}\n-----END PRIVATE KEY-----`
}

