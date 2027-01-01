import type {
	IEncryptedPayload,
	IRekeyPayloadOptions,
	IRekeyKeypairParams,
	IRekeyedKeypairResult,
	IDeriveAuthAndEncryptionOptions
} from '../types'
import { getSubtleCrypto, textEncoder } from '../cryptoUtils'
import { randomBytes, toBase64, fromBase64 } from './encodingUtils'
import { deriveAuthAndEncryptionKeys } from './keyDerivation'

const DEFAULT_ENCODING_DEPS = {
	randomBytes,
	toBase64,
	fromBase64
}

interface ICodedError extends Error {
	code?: string
}

function createCodedError(message: string, code: string): ICodedError {
	const err: ICodedError = new Error(message)
	err.code = code
	return err
}

function toErrorMessage(err: unknown): string {
	return err instanceof Error ? err.message : String(err)
}

/**
 * Encrypts raw bytes (e.g. PKCS#8 private key) into a standardized Katlux AES-GCM envelope.
 *
 * @param data - Raw byte buffer or Uint8Array to encrypt
 * @param key - AES-GCM CryptoKey (KEK)
 * @param options - Optional AAD, IV, or Key Identifier (kid)
 */
export async function encryptPayloadWithDeps(
	data: ArrayBuffer | Uint8Array,
	key: CryptoKey,
	options?: { iv?: Uint8Array; aad?: string | Uint8Array | ArrayBuffer; kid?: string },
	deps?: Partial<typeof DEFAULT_ENCODING_DEPS>
): Promise<IEncryptedPayload> {
	if (!data || (data instanceof Uint8Array && data.byteLength === 0) || (data instanceof ArrayBuffer && data.byteLength === 0)) {
		throw new Error('[CKeyManager] encryptPayload requires non-empty data buffer.')
	}
	if (!key || !key.algorithm || key.algorithm.name !== 'AES-GCM') {
		throw new Error('[CKeyManager] encryptPayload requires an AES-GCM CryptoKey.')
	}
	const subtle = getSubtleCrypto()
	const iv = options?.iv || (deps?.randomBytes ? deps.randomBytes(12) : randomBytes(12))
	const encryptParams: AesGcmParams = {
		name: 'AES-GCM',
		iv: iv as BufferSource
	}
	let hasAad = false
	if (options?.aad !== undefined && options?.aad !== null) {
		const aadBytes = typeof options.aad === 'string'
			? textEncoder.encode(options.aad)
			: (options.aad instanceof Uint8Array ? options.aad : new Uint8Array(options.aad))
		if (aadBytes.byteLength > 0) {
			encryptParams.additionalData = aadBytes as BufferSource
			hasAad = true
		}
	}

	const dataBytes = data instanceof Uint8Array ? data : new Uint8Array(data)
	const ciphertextBuffer = await subtle.encrypt(encryptParams, key, dataBytes as BufferSource)

	return {
		__encrypted: true,
		ciphertext: deps?.toBase64 ? deps.toBase64(ciphertextBuffer) : toBase64(ciphertextBuffer),
		iv: deps?.toBase64 ? deps.toBase64(iv) : toBase64(iv),
		alg: 'AES-GCM',
		...(options?.kid ? { kid: options.kid } : {}),
		...(hasAad ? { aad: true, aadScheme: 'explicit' } : {})
	}
}

export async function encryptPayload(
	data: ArrayBuffer | Uint8Array,
	key: CryptoKey,
	options?: { iv?: Uint8Array; aad?: string | Uint8Array | ArrayBuffer; kid?: string }
): Promise<IEncryptedPayload> {
	return encryptPayloadWithDeps(data, key, options)
}

/**
 * Decrypts an AES-GCM encrypted envelope back into raw bytes.
 *
 * @param payload - Standardized Katlux AES-GCM envelope
 * @param key - AES-GCM CryptoKey (KEK)
 * @param options - Optional AAD
 * @returns Raw decrypted ArrayBuffer
 */
export async function decryptPayloadWithDeps(
	payload: IEncryptedPayload,
	key: CryptoKey,
	options?: { aad?: string | Uint8Array | ArrayBuffer },
	deps?: Partial<typeof DEFAULT_ENCODING_DEPS>
): Promise<ArrayBuffer> {
	if (
		!payload ||
		typeof payload !== 'object' ||
		payload.__encrypted !== true ||
		typeof payload.ciphertext !== 'string' ||
		typeof payload.iv !== 'string'
	) {
		throw new Error('[CKeyManager] Invalid payload shape for decryptPayload: expected __encrypted, ciphertext, and iv.')
	}
	if (payload.alg && payload.alg !== 'AES-GCM') {
		throw new Error(`[CKeyManager] Unsupported algorithm '${payload.alg}': decryptPayload requires 'AES-GCM'.`)
	}
	if (!key || !key.algorithm || key.algorithm.name !== 'AES-GCM') {
		throw new Error('[CKeyManager] decryptPayload requires an AES-GCM CryptoKey.')
	}

	const subtle = getSubtleCrypto()
	const iv = deps?.fromBase64 ? deps.fromBase64(payload.iv) : fromBase64(payload.iv)
	let ciphertextBytes = deps?.fromBase64 ? deps.fromBase64(payload.ciphertext) : fromBase64(payload.ciphertext)
	if (payload.tag) {
		const tagBytes = deps?.fromBase64 ? deps.fromBase64(payload.tag) : fromBase64(payload.tag)
		const combined = new Uint8Array(ciphertextBytes.length + tagBytes.length)
		combined.set(ciphertextBytes, 0)
		combined.set(tagBytes, ciphertextBytes.length)
		ciphertextBytes.fill(0)
		tagBytes.fill(0)
		ciphertextBytes = combined
	}

	const decryptParams: AesGcmParams = {
		name: 'AES-GCM',
		iv: iv as BufferSource
	}
	if (options?.aad !== undefined && options?.aad !== null) {
		const aadBytes = typeof options.aad === 'string'
			? textEncoder.encode(options.aad)
			: (options.aad instanceof Uint8Array ? options.aad : new Uint8Array(options.aad))
		if (aadBytes.byteLength > 0) {
			decryptParams.additionalData = aadBytes as BufferSource
		}
	}

	try {
		return await subtle.decrypt(decryptParams, key, ciphertextBytes as BufferSource)
	} catch {
		throw createCodedError('[CKeyManager] ERR_REKEY_DECRYPT_FAILED: Decryption of encrypted payload failed.', 'ERR_REKEY_DECRYPT_FAILED')
	} finally {
		iv.fill(0)
		ciphertextBytes.fill(0)
	}
}

export async function decryptPayload(
	payload: IEncryptedPayload,
	key: CryptoKey,
	options?: { aad?: string | Uint8Array | ArrayBuffer }
): Promise<ArrayBuffer> {
	return decryptPayloadWithDeps(payload, key, options)
}

/**
 * Atomically re-keys an existing AES-GCM encrypted envelope from oldKey to newKey.
 * Decrypts with oldKey, derives a fresh random 96-bit IV, and re-encrypts with newKey.
 * Memory zeroization of internal plaintext and ciphertext buffers is guaranteed via try...finally.
 *
 * @param payload - Existing AES-GCM encrypted payload envelope
 * @param oldKey - Current AES-GCM CryptoKey (KEK)
 * @param newKey - New AES-GCM CryptoKey (KEK)
 * @param options - Optional AAD, newAad, and newKid overrides
 */
export async function rekeyEncryptedPayloadWithDeps(
	payload: IEncryptedPayload,
	oldKey: CryptoKey,
	newKey: CryptoKey,
	options?: IRekeyPayloadOptions,
	deps?: Partial<typeof DEFAULT_ENCODING_DEPS>
): Promise<IEncryptedPayload> {
	if (
		!payload ||
		typeof payload !== 'object' ||
		payload.__encrypted !== true ||
		typeof payload.ciphertext !== 'string' ||
		typeof payload.iv !== 'string'
	) {
		throw new Error('[CKeyManager] Invalid payload shape for rekeyEncryptedPayload: expected __encrypted, ciphertext, and iv.')
	}
	if (payload.alg && payload.alg !== 'AES-GCM') {
		throw new Error(`[CKeyManager] Unsupported algorithm '${payload.alg}': rekeyEncryptedPayload requires 'AES-GCM'.`)
	}
	if (!oldKey || !newKey) {
		throw new Error('[CKeyManager] Both oldKey and newKey CryptoKeys are required for rekeyEncryptedPayload.')
	}

	const subtle = getSubtleCrypto()
	const ivBytes = deps?.fromBase64 ? deps.fromBase64(payload.iv) : fromBase64(payload.iv)
	let ciphertextBytes = deps?.fromBase64 ? deps.fromBase64(payload.ciphertext) : fromBase64(payload.ciphertext)
	if (payload.tag) {
		const tagBytes = deps?.fromBase64 ? deps.fromBase64(payload.tag) : fromBase64(payload.tag)
		const combined = new Uint8Array(ciphertextBytes.length + tagBytes.length)
		combined.set(ciphertextBytes, 0)
		combined.set(tagBytes, ciphertextBytes.length)
		ciphertextBytes.fill(0)
		tagBytes.fill(0)
		ciphertextBytes = combined
	}

	let decryptedBuffer: ArrayBuffer | undefined
	let decryptedBytes: Uint8Array | undefined

	try {
		// 1. Decrypt using oldKey and original AAD
		const decryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: ivBytes as BufferSource
		}
		if (options?.aad !== undefined && options?.aad !== null) {
			const aadBytes = typeof options.aad === 'string'
				? textEncoder.encode(options.aad)
				: (options.aad instanceof Uint8Array ? options.aad : new Uint8Array(options.aad))
			if (aadBytes.byteLength > 0) {
				decryptParams.additionalData = aadBytes as BufferSource
			}
		}

		try {
			decryptedBuffer = await subtle.decrypt(decryptParams, oldKey, ciphertextBytes as BufferSource)
			decryptedBytes = new Uint8Array(decryptedBuffer)
		} catch {
			throw createCodedError('[CKeyManager] ERR_REKEY_DECRYPT_FAILED: Decryption of encrypted payload failed.', 'ERR_REKEY_DECRYPT_FAILED')
		}

		// 2. Generate fresh 96-bit IV for re-encryption
		const newIv = deps?.randomBytes ? deps.randomBytes(12) : randomBytes(12)
		const encryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: newIv as BufferSource
		}
		const effectiveNewAad = options?.newAad !== undefined ? options.newAad : options?.aad
		let hasNewAad = false
		if (effectiveNewAad !== undefined && effectiveNewAad !== null) {
			const newAadBytes = typeof effectiveNewAad === 'string'
				? textEncoder.encode(effectiveNewAad)
				: (effectiveNewAad instanceof Uint8Array ? effectiveNewAad : new Uint8Array(effectiveNewAad))
			if (newAadBytes.byteLength > 0) {
				encryptParams.additionalData = newAadBytes as BufferSource
				hasNewAad = true
			}
		}

		// 3. Re-encrypt with newKey
		const newCiphertextBuffer = await subtle.encrypt(encryptParams, newKey, decryptedBytes as BufferSource)

		const kid = options?.newKid !== undefined ? options.newKid : payload.kid

		return {
			__encrypted: true,
			ciphertext: deps?.toBase64 ? deps.toBase64(newCiphertextBuffer) : toBase64(newCiphertextBuffer),
			iv: deps?.toBase64 ? deps.toBase64(newIv) : toBase64(newIv),
			alg: 'AES-GCM',
			...(kid ? { kid } : {}),
			...(hasNewAad ? { aad: true, aadScheme: 'explicit' } : {})
		}
	} finally {
		// Best-effort memory zeroization of allocated buffers
		ivBytes.fill(0)
		ciphertextBytes.fill(0)
		if (decryptedBytes) {
			decryptedBytes.fill(0)
		}
	}
}

export async function rekeyEncryptedPayload(
	payload: IEncryptedPayload,
	oldKey: CryptoKey,
	newKey: CryptoKey,
	options?: IRekeyPayloadOptions
): Promise<IEncryptedPayload> {
	return rekeyEncryptedPayloadWithDeps(payload, oldKey, newKey, options)
}

const DEFAULT_REKEY_USER_KEYPAIR_DEPS = {
	...DEFAULT_ENCODING_DEPS,
	deriveAuthAndEncryptionKeys,
	decryptPayload,
	rekeyEncryptedPayload
}

/**
 * Zero-knowledge master passphrase re-keying pipeline for user keypairs.
 *
 * Persistence Contract:
 * The caller must persist `encryptedPrivateKey`, `encryptedSigningKey`, `newSalt`, and the server
 * auth verifier ATOMICALLY (within a single database transaction or API request).
 * Partial persistence will lock the user out permanently.
 *
 * Zeroization Notice:
 * JavaScript memory zeroization (`fill(0)`) is best-effort due to garbage collector copies,
 * string immutability, and V8/SpiderMonkey engine internals. It strictly zeroes typed array buffers
 * allocated within Katlux control.
 *
 * Key Extractability:
 * All derived Key-Encrypting Keys (KEKs) are strictly non-extractable (`extractable: false`).
 * `authKey` extractability follows `newKdfOptions.extractable` (defaults to false).
 *
 * @param params - Re-keying configuration parameters
 * @returns Rekeyed private key envelopes, new salt, and fresh derived subkeys
 */
export async function rekeyUserKeypairWithDeps(
	params: IRekeyKeypairParams,
	deps: Partial<typeof DEFAULT_REKEY_USER_KEYPAIR_DEPS> = DEFAULT_REKEY_USER_KEYPAIR_DEPS
): Promise<IRekeyedKeypairResult> {
	if (!params) {
		throw new Error('[CKeyManager] rekeyUserKeypair requires parameters.')
	}
	if (typeof params.currentPassphrase !== 'string' || !params.currentPassphrase) {
		throw new Error('[CKeyManager] currentPassphrase is required and must be a string.')
	}
	if (typeof params.newPassphrase !== 'string' || !params.newPassphrase) {
		throw new Error('[CKeyManager] newPassphrase is required and must be a string.')
	}
	if (params.newPassphrase === params.currentPassphrase) {
		throw createCodedError('[CKeyManager] ERR_REKEY_SAME_PASSPHRASE: New passphrase must be different from current passphrase.', 'ERR_REKEY_SAME_PASSPHRASE')
	}
	if (!params.encryptedPrivateKey || !params.encryptedSigningKey) {
		throw new Error('[CKeyManager] Both encryptedPrivateKey and encryptedSigningKey payloads are required.')
	}
	if (params.currentSalt === undefined || params.currentSalt === null) {
		throw new Error('[CKeyManager] currentSalt is required.')
	}

	const deriveFn = deps?.deriveAuthAndEncryptionKeys ?? deriveAuthAndEncryptionKeys
	const decryptFn = deps?.decryptPayload ?? decryptPayload
	const randomBytesFn = deps?.randomBytes ?? randomBytes
	const toBase64Fn = deps?.toBase64 ?? toBase64
	const rekeyPayloadFn = deps?.rekeyEncryptedPayload ?? rekeyEncryptedPayload

	// 1. Derive old keys from current passphrase and salt (KEK is non-extractable)
	const oldKeys = await deriveFn(
		params.currentPassphrase,
		params.currentSalt,
		{
			...(params.kdfOptions || {}),
			extractable: false,
			encryptionKeyExtractable: false
		}
	)

	// 2. Validate currentPassphrase BEFORE generating any new salt or keys (failure atomicity)
	let testPrivateKeyBytes: ArrayBuffer | undefined
	let testSigningKeyBytes: ArrayBuffer | undefined
	try {
		testPrivateKeyBytes = await decryptFn(params.encryptedPrivateKey, oldKeys.encryptionKey, {
			aad: params.privateKeyAad
		})
		testSigningKeyBytes = await decryptFn(params.encryptedSigningKey, oldKeys.encryptionKey, {
			aad: params.signingKeyAad
		})
	} catch {
		throw createCodedError('[CKeyManager] ERR_INVALID_CURRENT_PASSPHRASE: Current passphrase failed authentication/decryption.', 'ERR_INVALID_CURRENT_PASSPHRASE')
	} finally {
		if (testPrivateKeyBytes) new Uint8Array(testPrivateKeyBytes).fill(0)
		if (testSigningKeyBytes) new Uint8Array(testSigningKeyBytes).fill(0)
	}

	// 3. Generate a fresh 16-byte random salt for the new passphrase
	const newSaltBytes = randomBytesFn(16)
	const newSalt = toBase64Fn(newSaltBytes)

	// 4. Derive new subkeys (KEK is strictly non-extractable; authKey follows newKdfOptions.extractable)
	const newKdfOpts: IDeriveAuthAndEncryptionOptions = {
		...(params.kdfOptions || {}),
		...(params.newKdfOptions || {}),
		extractable: params.newKdfOptions?.extractable ?? params.kdfOptions?.extractable ?? false,
		encryptionKeyExtractable: false
	}
	const newKeys = await deriveFn(
		params.newPassphrase,
		newSalt,
		newKdfOpts
	)

	// 5. Re-encrypt both private key envelopes
	const rekeyedPrivateKey = await rekeyPayloadFn(
		params.encryptedPrivateKey,
		oldKeys.encryptionKey,
		newKeys.encryptionKey,
		{
			aad: params.privateKeyAad,
			newAad: params.newPrivateKeyAad ?? params.privateKeyAad
		}
	)

	const rekeyedSigningKey = await rekeyPayloadFn(
		params.encryptedSigningKey,
		oldKeys.encryptionKey,
		newKeys.encryptionKey,
		{
			aad: params.signingKeyAad,
			newAad: params.newSigningKeyAad ?? params.signingKeyAad
		}
	)

	// 6. Self-check before returning: decrypt with new KEK and verify public key continuity
	const subtle = getSubtleCrypto()
	let checkRsaBuffer: ArrayBuffer | undefined
	let checkEcdsaBuffer: ArrayBuffer | undefined
	let checkRsaBytes: Uint8Array | undefined
	let checkEcdsaBytes: Uint8Array | undefined

	try {
		const effectivePrivAad = params.newPrivateKeyAad ?? params.privateKeyAad
		const effectiveSignAad = params.newSigningKeyAad ?? params.signingKeyAad

		checkRsaBuffer = await decryptFn(rekeyedPrivateKey, newKeys.encryptionKey, {
			aad: effectivePrivAad
		})
		checkRsaBytes = new Uint8Array(checkRsaBuffer)

		checkEcdsaBuffer = await decryptFn(rekeyedSigningKey, newKeys.encryptionKey, {
			aad: effectiveSignAad
		})
		checkEcdsaBytes = new Uint8Array(checkEcdsaBuffer)

		if (params.publicKeys) {
			if (params.publicKeys.encryption) {
				const rsaAlgo = params.publicKeys.encryption.algorithm as Partial<RsaHashedKeyAlgorithm> & { hash?: string | { name?: string } }
				const hashName = (typeof rsaAlgo.hash === 'object' ? rsaAlgo.hash?.name : rsaAlgo.hash) || 'SHA-256'
				let rsaPrivKey: CryptoKey
				try {
					rsaPrivKey = await subtle.importKey(
						'pkcs8',
						checkRsaBytes as BufferSource,
						{ name: 'RSA-OAEP', hash: { name: hashName } },
						false,
						['decrypt']
					)
				} catch (importErr: unknown) {
					throw createCodedError(`[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: Failed to import rekeyed RSA private key: ${toErrorMessage(importErr)}`, 'ERR_REKEY_KEYPAIR_MISMATCH')
				}

				const probe = randomBytesFn(32)
				let decryptedProbeBuffer: ArrayBuffer
				try {
					const cipherProbe = await subtle.encrypt({ name: 'RSA-OAEP' }, params.publicKeys.encryption, probe as BufferSource)
					decryptedProbeBuffer = await subtle.decrypt({ name: 'RSA-OAEP' }, rsaPrivKey, cipherProbe)
				} catch (probeErr: unknown) {
					throw createCodedError(`[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: RSA encrypt/decrypt round-trip verification failed: ${toErrorMessage(probeErr)}`, 'ERR_REKEY_KEYPAIR_MISMATCH')
				}

				const decryptedProbeBytes = new Uint8Array(decryptedProbeBuffer)
				let match = decryptedProbeBytes.length === probe.length
				if (match) {
					for (let i = 0; i < probe.length; i++) {
						if (decryptedProbeBytes[i] !== probe[i]) {
							match = false
							break
						}
					}
				}
				probe.fill(0)
				decryptedProbeBytes.fill(0)
				if (!match) {
					throw createCodedError('[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: RSA round-trip decrypted probe does not match original.', 'ERR_REKEY_KEYPAIR_MISMATCH')
				}
			}

			if (params.publicKeys.signing) {
				const ecdsaAlgo = params.publicKeys.signing.algorithm as Partial<EcKeyAlgorithm>
				const namedCurve = ecdsaAlgo.namedCurve || 'P-256'
				const hashName = namedCurve === 'P-384' ? 'SHA-384' : namedCurve === 'P-521' ? 'SHA-512' : 'SHA-256'
				let ecdsaPrivKey: CryptoKey
				try {
					ecdsaPrivKey = await subtle.importKey(
						'pkcs8',
						checkEcdsaBytes as BufferSource,
						{ name: 'ECDSA', namedCurve },
						false,
						['sign']
					)
				} catch (importErr: unknown) {
					throw createCodedError(`[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: Failed to import rekeyed ECDSA signing key: ${toErrorMessage(importErr)}`, 'ERR_REKEY_KEYPAIR_MISMATCH')
				}

				const probe = randomBytesFn(32)
				let signature: ArrayBuffer
				let valid = false
				try {
					signature = await subtle.sign(
						{ name: 'ECDSA', hash: { name: hashName } },
						ecdsaPrivKey,
						probe as BufferSource
					)
					valid = await subtle.verify(
						{ name: 'ECDSA', hash: { name: hashName } },
						params.publicKeys.signing,
						signature,
						probe as BufferSource
					)
				} catch (signErr: unknown) {
					throw createCodedError(`[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: ECDSA sign/verify check failed: ${toErrorMessage(signErr)}`, 'ERR_REKEY_KEYPAIR_MISMATCH')
				} finally {
					probe.fill(0)
				}
				if (!valid) {
					throw createCodedError('[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: ECDSA signature did not verify against public signing key.', 'ERR_REKEY_KEYPAIR_MISMATCH')
				}
			}
		}
	} catch (selfCheckErr: unknown) {
		if ((selfCheckErr as ICodedError | null)?.code === 'ERR_REKEY_KEYPAIR_MISMATCH') {
			throw selfCheckErr
		}
		throw createCodedError(`[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: Self-check verification failed: ${toErrorMessage(selfCheckErr)}`, 'ERR_REKEY_KEYPAIR_MISMATCH')
	} finally {
		if (checkRsaBytes) checkRsaBytes.fill(0)
		if (checkEcdsaBytes) checkEcdsaBytes.fill(0)
	}

	return {
		encryptedPrivateKey: rekeyedPrivateKey,
		encryptedSigningKey: rekeyedSigningKey,
		newSalt,
		newKeys
	}
}

export async function rekeyUserKeypair(params: IRekeyKeypairParams): Promise<IRekeyedKeypairResult> {
	return rekeyUserKeypairWithDeps(params)
}
