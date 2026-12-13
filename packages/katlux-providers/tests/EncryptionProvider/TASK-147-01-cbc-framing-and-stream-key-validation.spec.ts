import { describe, it, expect, vi } from 'vitest'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import {
	createEncryptionStream,
	createDecryptionStream
} from '#providers/EncryptionProvider/CWebCryptoStreamCipher'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

async function runStream(
	inputChunks: Uint8Array[],
	transformStream: TransformStream<Uint8Array, Uint8Array>
): Promise<Uint8Array> {
	const reader = transformStream.readable.getReader()
	const writer = transformStream.writable.getWriter()

	const writePromise = (async () => {
		for (const chunk of inputChunks) {
			await writer.write(chunk)
		}
		await writer.close()
	})().catch(() => {
		// Suppress secondary writer rejection; reader surfaces the error
	})

	const outputChunks: Uint8Array[] = []
	while (true) {
		const { done, value } = await reader.read()
		if (done) break
		if (value) outputChunks.push(value)
	}

	await writePromise

	const totalLength = outputChunks.reduce((acc, c) => acc + c.length, 0)
	const out = new Uint8Array(totalLength)
	let offset = 0
	for (const c of outputChunks) {
		out.set(c, offset)
		offset += c.length
	}
	return out
}

describe('TASK-147-01: AES-CBC canonical HMAC framing & stream cipher strict key semantics', () => {
	describe('1. CWebCryptoAESCBCProvider canonical HMAC framing (negative + positive)', () => {
		const testKey = 'cbc-framing-security-test-passphrase-2026!'

		it('rejects AAD stripping + length/AAD suffix appended to ciphertext at HMAC verification before AES-CBC decrypt', async () => {
			const provider = new CWebCryptoAESCBCProvider(testKey, { kdf: 'pbkdf2', kdfIterations: 1_000 })
			// 12-byte AAD so 4-byte uint32 length + 12-byte AAD = 16 bytes (exact AES-CBC block multiple)
			const aadText = 'tenant-12345'
			const aadBytes = new TextEncoder().encode(aadText)
			expect(aadBytes.byteLength).toBe(12)

			const envelope = await provider.encryptValue({ secret: 'top-secret' }, { aad: aadText })
			expect(envelope.aad).toBe(true)

			const origCt = CKeyManager.fromBase64(envelope.ciphertext)

			// Forge 1: legacy unframed suffix (uint32be(aadLen) || aadBytes) appended to ciphertext, with aad flag stripped
			const forgedCtLegacy = new Uint8Array(origCt.byteLength + 4 + aadBytes.byteLength)
			forgedCtLegacy.set(origCt, 0)
			new DataView(forgedCtLegacy.buffer).setUint32(origCt.byteLength, aadBytes.byteLength, false)
			forgedCtLegacy.set(aadBytes, origCt.byteLength + 4)

			const strippedWithLegacySuffix: IEncryptedPayload = {
				...envelope,
				ciphertext: CKeyManager.toBase64(forgedCtLegacy)
			}
			delete strippedWithLegacySuffix.aad

			// Forge 2: canonical suffix (uint8(1) || uint32be(aadLen) || aadBytes) appended to ciphertext, with aad flag stripped
			const forgedCtFramedSuffix = new Uint8Array(origCt.byteLength + 1 + 4 + aadBytes.byteLength)
			forgedCtFramedSuffix.set(origCt, 0)
			forgedCtFramedSuffix[origCt.byteLength] = 1
			new DataView(forgedCtFramedSuffix.buffer).setUint32(origCt.byteLength + 1, aadBytes.byteLength, false)
			forgedCtFramedSuffix.set(aadBytes, origCt.byteLength + 5)

			const strippedWithFramedSuffix: IEncryptedPayload = {
				...envelope,
				ciphertext: CKeyManager.toBase64(forgedCtFramedSuffix)
			}
			delete strippedWithFramedSuffix.aad

			// Forge 3: stripping aad flag without touching ciphertext
			const strippedOnly: IEncryptedPayload = { ...envelope }
			delete strippedOnly.aad

			const decryptSpy = vi.spyOn(globalThis.crypto.subtle, 'decrypt')
			try {
				await expect(provider.decryptValue(strippedWithLegacySuffix)).rejects.toThrow(/HMAC authentication tag mismatch/)
				await expect(provider.decryptValue(strippedWithFramedSuffix)).rejects.toThrow(/HMAC authentication tag mismatch/)
				await expect(provider.decryptValue(strippedOnly)).rejects.toThrow(/HMAC authentication tag mismatch/)

				// Critical: MAC verification MUST fail before subtle.decrypt is ever invoked (no padding oracle)
				expect(decryptSpy).not.toHaveBeenCalled()
			} finally {
				decryptSpy.mockRestore()
			}
		})

		it('rejects AAD addition (unexpected AAD or ciphertext suffix split into AAD) at HMAC verification before decryption', async () => {
			const provider = new CWebCryptoAESCBCProvider(testKey, { kdf: 'pbkdf2', kdfIterations: 1_000 })
			const envelope = await provider.encryptValue({ secret: 'unbound-payload-longer-text-for-blocks' })
			expect(envelope.aad).toBeUndefined()

			const origCt = CKeyManager.fromBase64(envelope.ciphertext)
			const splitPrefix = origCt.slice(0, origCt.byteLength - 16)
			const fakeAad = origCt.slice(origCt.byteLength - 16)

			const tamperedSplit: IEncryptedPayload = {
				...envelope,
				ciphertext: CKeyManager.toBase64(splitPrefix),
				aad: true
			}

			const decryptSpy = vi.spyOn(globalThis.crypto.subtle, 'decrypt')
			try {
				await expect(provider.decryptValue(envelope, { aad: 'injected-aad' })).rejects.toThrow(/HMAC authentication tag mismatch/)
				await expect(provider.decryptValue(tamperedSplit, { aad: fakeAad })).rejects.toThrow(/HMAC authentication tag mismatch/)
				expect(decryptSpy).not.toHaveBeenCalled()
			} finally {
				decryptSpy.mockRestore()
			}
		})

		it('rejects algorithm field tampering in envelope metadata before decryption', async () => {
			const provider = new CWebCryptoAESCBCProvider(testKey, { kdf: 'pbkdf2', kdfIterations: 1_000 })
			const envelope = await provider.encryptValue({ secret: 'alg-bound' }, { aad: 'ctx-1' })

			const tamperedAlg: IEncryptedPayload = {
				...envelope,
				alg: 'AES-CBC'
			}

			const decryptSpy = vi.spyOn(globalThis.crypto.subtle, 'decrypt')
			try {
				await expect(provider.decryptValue(tamperedAlg, { aad: 'ctx-1' })).rejects.toThrow(/HMAC authentication tag mismatch/)
				expect(decryptSpy).not.toHaveBeenCalled()
			} finally {
				decryptSpy.mockRestore()
			}
		})

		it('buildCbcMacPayload produces strictly distinct byte sequences across all boundary shifts and AAD presence states', () => {
			const iv = new Uint8Array(16).fill(0xaa)
			const ct = new Uint8Array(16).fill(0xbb)
			const aad = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])

			// Empty AAD vs absent AAD
			const withoutAad = CWebCryptoAESCBCProvider.buildMacPayload(iv, ct, undefined)
			const withEmptyAad = CWebCryptoAESCBCProvider.buildMacPayload(iv, ct, new Uint8Array(0))
			expect(withoutAad).not.toEqual(withEmptyAad)

			// Shifted ciphertext + length + AAD vs explicit AAD
			const ctWithLegacyAad = new Uint8Array(ct.length + 4 + aad.length)
			ctWithLegacyAad.set(ct, 0)
			new DataView(ctWithLegacyAad.buffer).setUint32(ct.length, aad.length, false)
			ctWithLegacyAad.set(aad, ct.length + 4)

			const withAad = CWebCryptoAESCBCProvider.buildMacPayload(iv, ct, aad)
			const shiftedNoAad = CWebCryptoAESCBCProvider.buildMacPayload(iv, ctWithLegacyAad, undefined)
			expect(withAad).not.toEqual(shiftedNoAad)

			// Shifted IV/ciphertext boundary
			const shiftedIv = new Uint8Array(15).fill(0xaa)
			const shiftedCt = new Uint8Array([0xaa, ...ct])
			expect(CWebCryptoAESCBCProvider.buildMacPayload(iv, ct)).not.toEqual(CWebCryptoAESCBCProvider.buildMacPayload(shiftedIv, shiftedCt))
		})

		it('positive pair: round-trips AES-CBC envelopes cleanly with string AAD, binary AAD, contextual field AAD, and without AAD', async () => {
			const provider = new CWebCryptoAESCBCProvider(testKey, { kdf: 'pbkdf2', kdfIterations: 1_000 })

			// 1. Without AAD
			const encNoAad = await provider.encryptValue({ mode: 'no-aad' })
			expect(encNoAad.aad).toBeUndefined()
			expect(await provider.decryptValue(encNoAad)).toEqual({ mode: 'no-aad' })

			// 2. With string AAD
			const encStrAad = await provider.encryptValue({ mode: 'str-aad' }, { aad: 'tenant-12345' })
			expect(encStrAad.aad).toBe(true)
			expect(await provider.decryptValue(encStrAad, { aad: 'tenant-12345' })).toEqual({ mode: 'str-aad' })

			// 3. With binary Uint8Array AAD
			const binAad = new Uint8Array([0, 1, 2, 3, 255])
			const encBinAad = await provider.encryptValue({ mode: 'bin-aad' }, { aad: binAad })
			expect(encBinAad.aad).toBe(true)
			expect(await provider.decryptValue(encBinAad, { aad: binAad })).toEqual({ mode: 'bin-aad' })

			// 4. Contextual field-level AAD
			const record = { id: 'rec-77', ssn: '123-45-6789' }
			const encRecord = await provider.encrypt(record, { fields: ['ssn'], strict: true })
			expect(encRecord.ssn.aad).toBe(true)
			expect(await provider.decrypt(encRecord, { fields: ['ssn'], strict: true })).toEqual(record)
		})
	})

	describe('2. CWebCryptoStreamCipher explicit key types & 43-44 char passphrase PBKDF2 derivation (negative + positive)', () => {
		const samplePayload = new TextEncoder().encode('Stream payload verifying strict key material semantics')

		it('derives 43-char and 44-char base64-looking strings via PBKDF2 instead of raw-key guessing', async () => {
			const rawKey = await CKeyManager.generateAESKey(256, 'AES-KW', true)
			const b64_44 = await CKeyManager.exportAESKey(rawKey) // 44 chars with trailing '='
			const b64_43 = b64_44.replace(/=+$/, '') // 43 chars unpadded
			const passphrase43 = 'CorrectHorseBatteryStaplePassphrase2026xxxx' // 43 base64-alphabet chars
			const passphrase44 = 'MyCompanyProductionDatabasePassphrase2026Ab=' // 44 base64-looking chars
			const prefixedB64 = `base64:${b64_44}`

			expect(b64_44.length).toBe(44)
			expect(b64_43.length).toBe(43)
			expect(passphrase43.length).toBe(43)
			expect(passphrase44.length).toBe(44)

			for (const secretString of [b64_44, b64_43, passphrase43, passphrase44, prefixedB64]) {
				const deriveKeySpy = vi.spyOn(globalThis.crypto.subtle, 'deriveKey')
				try {
					const encrypted = await runStream(
						[samplePayload],
						createEncryptionStream({ key: secretString, chunkSize: 4096, kdfIterations: 1_000 })
					)

					// PBKDF2 deriveKey MUST have been called during encryption
					expect(deriveKeySpy).toHaveBeenCalledTimes(1)
					const kdfAlgo = deriveKeySpy.mock.calls[0]?.[0] as Pbkdf2Params
					expect(kdfAlgo.name).toBe('PBKDF2')
					expect(kdfAlgo.iterations).toBe(1_000)

					// Round-trip decryption with matching passphrase & iterations succeeds via PBKDF2
					const decrypted = await runStream(
						[encrypted],
						createDecryptionStream({ key: secretString, kdfIterations: 1_000 })
					)
					expect(decrypted).toEqual(samplePayload)
					expect(deriveKeySpy).toHaveBeenCalledTimes(2)

					// Mismatched PBKDF2 iterations MUST fail DEK unwrap (proving KDF is actually used)
					await expect(
						runStream([encrypted], createDecryptionStream({ key: secretString, kdfIterations: 2_000 }))
					).rejects.toThrow('ERR_STREAM_AUTH_FAILED')
				} finally {
					deriveKeySpy.mockRestore()
				}
			}

			// A stream encrypted with the 44-char exported base64 string MUST NOT be decryptable by the raw CryptoKey or raw bytes
			const encryptedWithString = await runStream(
				[samplePayload],
				createEncryptionStream({ key: b64_44, chunkSize: 4096, kdfIterations: 1_000 })
			)
			await expect(
				runStream([encryptedWithString], createDecryptionStream({ key: rawKey }))
			).rejects.toThrow('ERR_STREAM_AUTH_FAILED')
			await expect(
				runStream([encryptedWithString], createDecryptionStream({ key: CKeyManager.fromBase64(b64_44) }))
			).rejects.toThrow('ERR_STREAM_AUTH_FAILED')

			// PBKDF2 iteration ceiling is enforced on 43-44 char base64-looking strings too
			await expect(
				runStream([samplePayload], createEncryptionStream({ key: passphrase43, kdfIterations: 2_000_000 }))
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
		})

		it('positive pair: explicit Uint8Array, ArrayBuffer, Buffer, CryptoKey, and callback keys wrap/unwrap directly without PBKDF2', async () => {
			const rawBytes = CKeyManager.randomBytes(32)
			const arrayBuf: ArrayBuffer = new Uint8Array(rawBytes).buffer
			const nodeBuf = Buffer.from(rawBytes)
			const cryptoKey = await CKeyManager.importAESKey(CKeyManager.toBase64(rawBytes), 'AES-KW', false)

			const deriveKeySpy = vi.spyOn(globalThis.crypto.subtle, 'deriveKey')
			try {
				const encrypted = await runStream(
					[samplePayload],
					createEncryptionStream({ key: rawBytes, chunkSize: 4096 })
				)
				expect(deriveKeySpy).not.toHaveBeenCalled()

				for (const keyVariant of [rawBytes, arrayBuf, nodeBuf, cryptoKey, () => rawBytes, async () => cryptoKey]) {
					const decrypted = await runStream([encrypted], createDecryptionStream({ key: keyVariant }))
					expect(decrypted).toEqual(samplePayload)
				}
				expect(deriveKeySpy).not.toHaveBeenCalled()
			} finally {
				deriveKeySpy.mockRestore()
			}
		})

		it('delegates key-type validation to shared assertValidKeyMaterial across encrypt, decrypt, and keyring paths', async () => {
			const validKey = await CKeyManager.generateAESKey(256, 'AES-KW', true)
			const encryptedWithKid = await runStream(
				[samplePayload],
				createEncryptionStream({ key: validKey, kid: 'k1', chunkSize: 4096 })
			)

			const invalidKeys: Array<{ label: string; value: unknown; pattern: RegExp }> = [
				{ label: 'options object', value: { key: 'secret', kid: 'k1' }, pattern: /ERR_INVALID_KEY_TYPE.*options object/ },
				{ label: 'JWK object', value: { kty: 'oct', k: 'AAAA' }, pattern: /ERR_INVALID_KEY_TYPE.*JWK object/ },
				{ label: 'number 0 (falsy)', value: 0, pattern: /ERR_INVALID_KEY_TYPE.*number/ },
				{ label: 'boolean false (falsy)', value: false, pattern: /ERR_INVALID_KEY_TYPE.*boolean/ },
				{ label: 'number 123', value: 123, pattern: /ERR_INVALID_KEY_TYPE.*number/ },
				{ label: 'Date instance', value: new Date(), pattern: /ERR_INVALID_KEY_TYPE.*Date/ },
				{ label: 'Array', value: [1, 2, 3], pattern: /ERR_INVALID_KEY_TYPE.*Array/ },
				{ label: 'callback returning options object', value: () => ({ key: 'secret' }), pattern: /ERR_INVALID_KEY_TYPE.*options object/ }
			]

			for (const sample of invalidKeys) {
				// Encrypt stream rejects invalid key types with ERR_INVALID_KEY_TYPE
				await expect(
					runStream([samplePayload], createEncryptionStream({ key: sample.value as any, kdfIterations: 1_000 })),
					`encrypt: ${sample.label}`
				).rejects.toThrow(sample.pattern)

				// Decrypt stream direct key rejects invalid key types with ERR_INVALID_KEY_TYPE
				await expect(
					runStream([encryptedWithKid], createDecryptionStream({ key: sample.value as any, kdfIterations: 1_000 })),
					`decrypt direct: ${sample.label}`
				).rejects.toThrow(sample.pattern)

				// Decrypt stream keyring entry rejects invalid key types with ERR_INVALID_KEY_TYPE
				await expect(
					runStream(
						[encryptedWithKid],
						createDecryptionStream({ keyring: { k1: sample.value as any }, kdfIterations: 1_000 })
					),
					`decrypt keyring: ${sample.label}`
				).rejects.toThrow(sample.pattern)
			}

			// Invalid raw binary key lengths are rejected explicitly
			await expect(
				runStream([samplePayload], createEncryptionStream({ key: new Uint8Array(20) }))
			).rejects.toThrow(/Invalid AES key length/)
		})
	})
})

