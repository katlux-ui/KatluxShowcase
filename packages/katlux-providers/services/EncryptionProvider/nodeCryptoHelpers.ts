import * as crypto from 'node:crypto'
import type { IEncryptedPayload, IEncryptionContext } from './types'

export interface ICachedNodeKeyEntry {
	key: Buffer
	salt?: string
	kdf?: string
	iter?: number
}

/** Converts optional HKDF info string/typed-array into a Node Buffer. */
export function resolveInfoBuffer(infoRaw?: string | Uint8Array | ArrayBuffer): Buffer {
	if (!infoRaw) return Buffer.from('katlux-derived-aes-key')
	if (Buffer.isBuffer(infoRaw)) return infoRaw as Buffer
	if (infoRaw instanceof Uint8Array) return Buffer.from(infoRaw.buffer, infoRaw.byteOffset, infoRaw.byteLength)
	if (typeof infoRaw === 'string') return Buffer.from(infoRaw, 'utf8')
	return Buffer.from(infoRaw as ArrayBuffer)
}

/** Validates and normalizes resolved key material for Node crypto operations. */
export function validateAndNormalizeNodeRawKey(rawKey: any, syncOnlyLabel: string): string | Buffer {
	if (
		!rawKey ||
		(typeof rawKey === 'string' && rawKey.trim().length === 0) ||
		(typeof rawKey === 'object' && 'byteLength' in rawKey && (rawKey as any).byteLength === 0)
	) {
		throw new Error('[CNodeCryptoEncryptionProvider] Key provider resolved to empty or undefined key.')
	}

	if (typeof rawKey === 'object') {
		if (Buffer.isBuffer(rawKey)) return rawKey
		if (rawKey instanceof ArrayBuffer) return Buffer.from(rawKey)
		if (rawKey instanceof Uint8Array) return Buffer.from(rawKey.buffer, rawKey.byteOffset, rawKey.byteLength)
		throw new Error(
			`[CNodeCryptoEncryptionProvider] CryptoKey objects cannot be used with the ` +
			`${syncOnlyLabel}provider. Use a string passphrase, Buffer, or ArrayBuffer.`
		)
	}

	return rawKey
}

/** Enforces KDF strategy allow-list and strict-mode legacy safeguards. */
export function assertNodeKdfAllowed(
	kdf: string,
	isEncrypt: boolean,
	options?: IEncryptionContext,
	providerAllowInsecure?: boolean,
	baseAllowInsecure?: boolean
): void {
	if (kdf !== 'pbkdf2' && kdf !== 'hkdf' && kdf !== 'none') {
		throw new Error(`[CNodeCryptoEncryptionProvider] Unsupported KDF strategy: '${kdf}'. Expected 'pbkdf2', 'hkdf', or 'none'.`)
	}
	if (kdf === 'none') {
		if (isEncrypt) {
			throw new Error(`[CNodeCryptoEncryptionProvider] ERR_INSECURE_KDF: Encryption with kdf: 'none' is disallowed.`)
		}
		const allowInsecure = Boolean(options?.allowInsecureKdf ?? providerAllowInsecure ?? baseAllowInsecure)
		if (!allowInsecure) {
			throw new Error(`[CNodeCryptoEncryptionProvider] ERR_INSECURE_KDF: Decrypting legacy envelopes with kdf: 'none' (or missing kdf) requires allowInsecureKdf: true.`)
		}
	}
}

/** Zeroes and evicts the oldest entry when the per-salt LRU cache exceeds capacity. */
export function insertWithSaltLruEviction(
	cache: Map<string, ICachedNodeKeyEntry>,
	compoundKey: string,
	entry: ICachedNodeKeyEntry,
	isKeyRetained: (key: Buffer) => boolean,
	maxSize = 100
): void {
	if (cache.size >= maxSize) {
		const oldest = cache.keys().next().value
		if (oldest !== undefined) {
			const oldEntry = cache.get(oldest)
			if (oldEntry && !isKeyRetained(oldEntry.key)) {
				oldEntry.key.fill(0)
			}
			cache.delete(oldest)
		}
	}
	cache.set(compoundKey, entry)
}

/** Encrypts JSON-serializable data with AES-256-GCM into an envelope. */
export function sealNodeAesGcmEnvelope(
	data: any,
	derived: ICachedNodeKeyEntry,
	aad: string | Uint8Array | ArrayBuffer | undefined,
	kid: string | undefined,
	randomBytes: (len: number) => Buffer
): IEncryptedPayload {
	const jsonString = JSON.stringify(data)
	const iv = randomBytes(12)
	const cipher = crypto.createCipheriv('aes-256-gcm', derived.key, iv)

	let hasAad = false
	if (aad) {
		const aadBuffer = Buffer.isBuffer(aad) ? aad : Buffer.from(typeof aad === 'string' ? aad : new Uint8Array(aad))
		if (aadBuffer.length > 0) {
			cipher.setAAD(aadBuffer)
			hasAad = true
		}
	}

	const encryptedBuffer = Buffer.concat([
		cipher.update(jsonString, 'utf8'),
		cipher.final()
	])
	const authTag = cipher.getAuthTag()
	const combinedCiphertext = Buffer.concat([encryptedBuffer, authTag])

	return {
		__encrypted: true,
		ciphertext: combinedCiphertext.toString('base64'),
		iv: iv.toString('base64'),
		alg: 'AES-GCM',
		...(derived.salt ? { salt: derived.salt } : {}),
		...(derived.kdf && derived.kdf !== 'none' && derived.kdf !== 'raw' ? { kdf: derived.kdf } : {}),
		...(derived.iter ? { iter: derived.iter } : {}),
		...(kid ? { kid } : {}),
		...(hasAad ? { aad: true } : {})
	}
}

/** Decrypts an AES-256-GCM envelope using Node's native decipher factory. */
export function unsealNodeAesGcmEnvelope(
	payload: IEncryptedPayload,
	key: Buffer,
	aad: string | Uint8Array | ArrayBuffer | undefined,
	options: IEncryptionContext | undefined,
	createDecipheriv: (algorithm: string, key: crypto.CipherKey, iv: crypto.BinaryLike | null, opts?: crypto.CipherCCMOptions) => crypto.DecipherGCM
): any {
	const iv = Buffer.from(payload.iv!, 'base64')
	const fullCiphertext = Buffer.from(payload.ciphertext, 'base64')

	let ciphertext: Buffer
	let authTag: Buffer

	if (payload.tag) {
		ciphertext = fullCiphertext
		authTag = Buffer.from(payload.tag, 'base64')
		if (authTag.length !== 16) {
			throw new Error('[CNodeCryptoEncryptionProvider] Authentication tag must be exactly 16 bytes for AES-256-GCM')
		}
	} else {
		if (fullCiphertext.length < 16) {
			throw new Error('Ciphertext too short to contain authentication tag')
		}
		ciphertext = fullCiphertext.subarray(0, fullCiphertext.length - 16)
		authTag = fullCiphertext.subarray(fullCiphertext.length - 16)
	}

	const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
	decipher.setAuthTag(authTag)

	let hasAad = false
	const aadExpected = Boolean(
		aad ||
		options?.aad !== undefined ||
		options?.baseAad !== undefined ||
		options?.bindRequestContextAad === true ||
		(options?.aadFields && options.aadFields.length > 0)
	)

	if (options?.strict && aadExpected) {
		if (payload.aad === false) {
			throw new Error('[CNodeCryptoEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Envelope explicitly specifies aad=false but AAD is required under strict mode.')
		}
		if (!aad) {
			throw new Error('[CNodeCryptoEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Expected Authenticated Additional Data (AAD) is missing under strict mode.')
		}
	}

	if (payload.aad === true && !aad) {
		const prefix = options?.strict ? '[CNodeCryptoEncryptionProvider] ERR_STRICT_AAD_VIOLATION:' : '[CNodeCryptoEncryptionProvider]'
		throw new Error(`${prefix} Payload requires Authenticated Additional Data (AAD) for decryption, but none was provided.`)
	}

	const shouldApplyAad = payload.aad === true || (payload.aad !== false && (options?.strict || options?.bindRequestContextAad === true || options?.aad !== undefined || Boolean(aad)))
	if (shouldApplyAad && aad) {
		const aadBuffer = Buffer.isBuffer(aad) ? aad : Buffer.from(typeof aad === 'string' ? aad : new Uint8Array(aad))
		if (aadBuffer.length > 0) {
			decipher.setAAD(aadBuffer)
			hasAad = true
		}
	}

	let decrypted: Buffer
	try {
		decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()])
	} catch (firstErr: any) {
		if (!payload.aad && hasAad && !options?.strict) {
			try {
				const fallbackDecipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
				fallbackDecipher.setAuthTag(authTag)
				decrypted = Buffer.concat([fallbackDecipher.update(ciphertext), fallbackDecipher.final()])
			} catch {
				throw firstErr
			}
		} else {
			throw firstErr
		}
	}

	try {
		const jsonString = decrypted.toString('utf8')
		return JSON.parse(jsonString)
	} finally {
		decrypted.fill(0)
	}
}

