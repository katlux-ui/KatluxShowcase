import { describe, it, expect, vi, afterEach } from 'vitest'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CRSAEncryptionProvider } from '#providers/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '#providers/EncryptionProvider/CECDHEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { unsealNodeAesGcmRaw } from '#providers/EncryptionProvider/nodeCryptoHelpers'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

const INVALID_GCM_IV_LENGTHS = [1, 4, 8, 11, 13, 16, 24, 32] as const

describe('AEncryptionProvider', () => {
	const rawKey = new Uint8Array(32).fill(0x42)

	afterEach(() => {
		vi.restoreAllMocks()
	})

	describe('AES-GCM 12-byte IV enforcement on decryption', () => {
		it('accepts valid 12-byte IVs and rejects non-12-byte IVs in CWebCryptoEncryptionProvider', async () => {
			const provider = new CWebCryptoEncryptionProvider(rawKey)
			const payload = { secret: 'webcrypto-iv-test', count: 42 }
			const encrypted = await provider.encrypt(payload)

			expect(CKeyManager.fromBase64(encrypted.iv!).byteLength).toBe(12)
			await expect(provider.decrypt(encrypted)).resolves.toEqual(payload)

			const subtleDecryptSpy = vi.spyOn(globalThis.crypto.subtle, 'decrypt')

			for (const len of INVALID_GCM_IV_LENGTHS) {
				const badIv = CKeyManager.toBase64(new Uint8Array(len).fill(0x11))
				const forged: IEncryptedPayload = { ...encrypted, iv: badIv }
				await expect(provider.decrypt(forged)).rejects.toThrow(
					/IV must be exactly 12 bytes for AES-256-GCM/
				)
				await expect(provider.decryptValue(forged)).rejects.toThrow(
					/IV must be exactly 12 bytes for AES-256-GCM/
				)
			}

			expect(subtleDecryptSpy).not.toHaveBeenCalled()
		})

		it('rejects non-12-byte IVs before PBKDF2 key derivation and in field-level strict mode', async () => {
			const provider = new CWebCryptoEncryptionProvider('passphrase-iv-guard', { kdfIterations: 1000 })
			const encryptedRecord = await provider.encrypt({ id: 'rec-1', ssn: '123-45-6789' }, { fields: ['ssn'] })
			const deriveKeySpy = vi.spyOn(CKeyManager, 'deriveKey')

			const forgedRecord = {
				...encryptedRecord,
				ssn: {
					...encryptedRecord.ssn,
					iv: CKeyManager.toBase64(new Uint8Array(16).fill(0x22))
				}
			}

			await expect(provider.decrypt(forgedRecord, { fields: ['ssn'], strict: true })).rejects.toThrow(
				/IV must be exactly 12 bytes for AES-256-GCM/
			)
			expect(deriveKeySpy).not.toHaveBeenCalled()

			await expect(provider.decrypt(encryptedRecord, { fields: ['ssn'], strict: true })).resolves.toEqual({
				id: 'rec-1',
				ssn: '123-45-6789'
			})
		})

		it('accepts valid 12-byte IVs and rejects non-12-byte IVs in CNodeCryptoEncryptionProvider (async, sync, and raw unseal)', async () => {
			const provider = new CNodeCryptoEncryptionProvider(rawKey)
			const payload = { secret: 'nodecrypto-iv-test', ok: true }
			const encrypted = provider.encryptSync(payload)

			expect(CKeyManager.fromBase64(encrypted.iv!).byteLength).toBe(12)
			expect(provider.decryptSync(encrypted)).toEqual(payload)
			await expect(provider.decrypt(encrypted)).resolves.toEqual(payload)

			const createDecipherivSpy = vi.spyOn(CNodeCryptoEncryptionProvider, 'createDecipheriv')

			for (const len of INVALID_GCM_IV_LENGTHS) {
				const badIv = Buffer.alloc(len, 0x33).toString('base64')
				const forged: IEncryptedPayload = { ...encrypted, iv: badIv }

				expect(() => provider.decryptSync(forged)).toThrow(
					/IV must be exactly 12 bytes for AES-256-GCM/
				)
				expect(() => provider.decryptValueSync(forged)).toThrow(
					/IV must be exactly 12 bytes for AES-256-GCM/
				)
				await expect(provider.decrypt(forged)).rejects.toThrow(
					/IV must be exactly 12 bytes for AES-256-GCM/
				)
				expect(() =>
					unsealNodeAesGcmRaw(
						forged,
						Buffer.from(rawKey),
						undefined,
						CNodeCryptoEncryptionProvider.createDecipheriv
					)
				).toThrow(/IV must be exactly 12 bytes for AES-256-GCM/)
			}

			expect(createDecipherivSpy).not.toHaveBeenCalled()
		})

		it('rejects non-12-byte IVs and accepts 12-byte IVs in CRSAEncryptionProvider and CECDHEncryptionProvider', async () => {
			const rsaPair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', false)
			const rsaProvider = new CRSAEncryptionProvider(rsaPair.publicKey, rsaPair.privateKey)
			const rsaPayload = { doc: 'rsa-iv-check' }
			const rsaEncrypted = await rsaProvider.encrypt(rsaPayload)

			await expect(rsaProvider.decrypt(rsaEncrypted)).resolves.toEqual(rsaPayload)

			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdhProvider = new CECDHEncryptionProvider(ecdhPair.publicKey, ecdhPair.privateKey, 'P-256')
			const ecdhPayload = { doc: 'ecdh-iv-check' }
			const ecdhEncrypted = await ecdhProvider.encrypt(ecdhPayload)

			await expect(ecdhProvider.decrypt(ecdhEncrypted)).resolves.toEqual(ecdhPayload)

			const subtleDecryptSpy = vi.spyOn(globalThis.crypto.subtle, 'decrypt')

			for (const len of [4, 16]) {
				const badIv = CKeyManager.toBase64(new Uint8Array(len).fill(0x55))
				await expect(rsaProvider.decrypt({ ...rsaEncrypted, iv: badIv })).rejects.toThrow(
					/IV must be exactly 12 bytes for AES-256-GCM/
				)
				await expect(ecdhProvider.decrypt({ ...ecdhEncrypted, iv: badIv })).rejects.toThrow(
					/IV must be exactly 12 bytes for AES-256-GCM/
				)
			}

			expect(subtleDecryptSpy).not.toHaveBeenCalled()
		})

		it('rejects malformed base64 IV strings on AES-GCM decryption', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(rawKey)
			const nodeProvider = new CNodeCryptoEncryptionProvider(rawKey)
			const webEncrypted = await webProvider.encrypt({ ok: 1 })
			const nodeEncrypted = nodeProvider.encryptSync({ ok: 1 })

			await expect(webProvider.decrypt({ ...webEncrypted, iv: 'not*valid*base64!' })).rejects.toThrow(
				/Invalid base64 string/
			)
			expect(() => nodeProvider.decryptSync({ ...nodeEncrypted, iv: 'not*valid*base64!' })).toThrow(
				/Invalid base64 string/
			)
		})

		it('preserves 16-byte IV support for CWebCryptoAESCBCProvider (complementary non-GCM algorithm)', async () => {
			const cbcProvider = new CWebCryptoAESCBCProvider('cbc-passphrase-test', { kdfIterations: 1000 })
			const payload = { mode: 'AES-CBC-16B-IV' }
			const encrypted = await cbcProvider.encrypt(payload)

			expect(CKeyManager.fromBase64(encrypted.iv!).byteLength).toBe(16)
			await expect(cbcProvider.decrypt(encrypted)).resolves.toEqual(payload)
		})
	})
})
