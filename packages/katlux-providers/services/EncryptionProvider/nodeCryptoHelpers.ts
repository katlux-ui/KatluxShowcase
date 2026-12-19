import type * as NodeCrypto from 'node:crypto'
import type { IEncryptedPayload, TAadScheme } from './types'
import { combineCiphertextAndTag, decodeAndValidateAesGcmIv } from './encryptionHelpers'
import {
	assertValidKeyMaterial,
	isBinaryKeyMaterial,
	isCryptoKeyLike,
	toKeyUint8Array
} from './cryptoUtils'

let cachedNodeCrypto: typeof NodeCrypto | undefined

/** Lazily resolves Node's built-in `node:crypto` module without a static import that triggers Vite browser-externalization warnings. */
export function getNodeCrypto(): typeof NodeCrypto {
	if (cachedNodeCrypto) return cachedNodeCrypto
	const proc = (globalThis as { process?: { getBuiltinModule?: (id: string) => typeof NodeCrypto | undefined } }).process
	if (proc && typeof proc.getBuiltinModule === 'function') {
		const mod = proc.getBuiltinModule('node:crypto')
		if (mod) {
			cachedNodeCrypto = mod
			return mod
		}
	}
	throw new Error('[CNodeCryptoEncryptionProvider] node:crypto is only available in Node.js environments.')
}

const crypto = new Proxy({} as typeof NodeCrypto, {
	get: (_target, prop) => Reflect.get(getNodeCrypto(), prop)
})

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
export function validateAndNormalizeNodeRawKey(rawKey: unknown, syncOnlyLabel: string): string | Buffer {
	if (isCryptoKeyLike(rawKey)) {
		throw new Error(
			`[CNodeCryptoEncryptionProvider] CryptoKey objects cannot be used with the ` +
			`${syncOnlyLabel}provider. Use a string passphrase, Buffer, or ArrayBuffer.`
		)
	}

	assertValidKeyMaterial(rawKey, {
		context: 'CNodeCryptoEncryptionProvider',
		allowFunction: false,
		allowCryptoKey: false,
		emptyMessage: '[CNodeCryptoEncryptionProvider] Key provider resolved to empty or undefined key.'
	})

	if (Buffer.isBuffer(rawKey)) return rawKey
	if (isBinaryKeyMaterial(rawKey)) {
		const bytes = toKeyUint8Array(rawKey)
		return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	}

	return rawKey as string
}

/** Encrypts serialized plaintext bytes with AES-256-GCM into an envelope. */
export function sealNodeAesGcmEnvelope(
	plaintextBytes: Uint8Array,
	derived: ICachedNodeKeyEntry,
	aadBytes: Uint8Array | undefined,
	kid: string | undefined,
	randomBytes: (len: number) => Buffer,
	aadScheme?: TAadScheme
): IEncryptedPayload {
	const iv = randomBytes(12)
	const cipher = crypto.createCipheriv('aes-256-gcm', derived.key, iv)

	if (aadBytes && aadBytes.byteLength > 0) {
		cipher.setAAD(Buffer.from(aadBytes.buffer, aadBytes.byteOffset, aadBytes.byteLength))
	}

	const encryptedBuffer = Buffer.concat([
		cipher.update(plaintextBytes),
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
		...(aadBytes && aadBytes.byteLength > 0 ? { aad: true, ...(aadScheme ? { aadScheme } : {}) } : {})
	}
}

/** Decrypts an AES-256-GCM envelope into raw plaintext bytes using Node's native decipher factory. */
export function unsealNodeAesGcmRaw(
	payload: IEncryptedPayload,
	key: Buffer,
	aadBytes: Uint8Array | undefined,
	createDecipheriv: (algorithm: string, key: NodeCrypto.CipherKey, iv: NodeCrypto.BinaryLike | null, opts?: NodeCrypto.CipherCCMOptions) => NodeCrypto.DecipherGCM
): Buffer {
	const ivBytes = decodeAndValidateAesGcmIv(payload.iv, 'CNodeCryptoEncryptionProvider')
	const iv = Buffer.from(ivBytes.buffer, ivBytes.byteOffset, ivBytes.byteLength)
	const combined = combineCiphertextAndTag(payload.ciphertext, payload.tag, 16, 'CNodeCryptoEncryptionProvider')
	if (combined.length < 16) {
		throw new Error('Ciphertext too short to contain authentication tag')
	}

	const ciphertext = Buffer.from(combined.buffer, combined.byteOffset, combined.byteLength - 16)
	const authTag = Buffer.from(combined.buffer, combined.byteOffset + combined.byteLength - 16, 16)

	const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
	decipher.setAuthTag(authTag)
	if (aadBytes && aadBytes.byteLength > 0) {
		decipher.setAAD(Buffer.from(aadBytes.buffer, aadBytes.byteOffset, aadBytes.byteLength))
	}

	return Buffer.concat([decipher.update(ciphertext), decipher.final()])
}

