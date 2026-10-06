import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as crypto from 'node:crypto'
import { CNodeCryptoEncryptionProvider } from './CNodeCryptoEncryptionProvider'
import { CWebCryptoEncryptionProvider } from './CWebCryptoEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { isAuthOrDecryptionError } from './cryptoUtils'
import type { IEncryptedPayload } from './types'

const createDecipherivSpy = vi.fn()

vi.mock('node:crypto', async (importOriginal) => {
	const actual = await importOriginal<typeof import('node:crypto')>()
	return {
		...actual,
		createDecipheriv: (...args: any[]) => {
			createDecipherivSpy(...args)
			return (actual.createDecipheriv as any)(...args)
		}
	}
})

describe('C2: Node GCM Authentication Tag Truncation Security (TASK-025-2)', { timeout: 20000 }, () => {
	const secretKey = 'gcm-tag-truncation-test-secret-key-32b!'
	let provider: CNodeCryptoEncryptionProvider
	let webCryptoProvider: CWebCryptoEncryptionProvider

	beforeEach(() => {
		provider = new CNodeCryptoEncryptionProvider(secretKey, { kdfIterations: 1000 })
		webCryptoProvider = new CWebCryptoEncryptionProvider(secretKey, { kdfIterations: 1000 })
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('rejects async decrypt() with a truncated separate tag field (12, 8, 4 bytes)', async () => {
		const payload = { account: 'ACC-777', amount: 500000 }
		const encrypted = await provider.encrypt(payload)

		const fullCiphertext = Buffer.from(encrypted.ciphertext, 'base64')
		const actualCiphertext = fullCiphertext.subarray(0, fullCiphertext.length - 16)
		const actualTag = fullCiphertext.subarray(fullCiphertext.length - 16)

		// 1. Valid 16-byte separate tag passes
		const validPayload: IEncryptedPayload = {
			...encrypted,
			ciphertext: actualCiphertext.toString('base64'),
			tag: actualTag.toString('base64')
		}
		const validResult = await provider.decrypt(validPayload)
		expect(validResult).toEqual(payload)

		// 2. Truncated tags (15, 12, 8, 4 bytes) must all reject asynchronously
		for (const len of [15, 12, 8, 4, 1]) {
			const truncatedTag = actualTag.subarray(0, len)
			const forgedPayload: IEncryptedPayload = {
				...encrypted,
				ciphertext: actualCiphertext.toString('base64'),
				tag: truncatedTag.toString('base64')
			}

			await expect(provider.decrypt(forgedPayload)).rejects.toThrow(
				/Authentication tag must be exactly 16 bytes/
			)
			await expect(provider.decryptValue(forgedPayload)).rejects.toThrow(
				/Authentication tag must be exactly 16 bytes/
			)
		}
	})

	it('rejects combined format ciphertext with truncated authentication tag', async () => {
		const payload = { patientId: 'PT-994', diagnosis: 'Asthma' }
		const encrypted = await provider.encrypt(payload)

		// In combined format, tag is appended to ciphertext
		const fullBytes = Buffer.from(encrypted.ciphertext, 'base64')
		expect(fullBytes.length).toBeGreaterThan(16)

		// Strip 4 bytes off the tag end
		for (const stripBytes of [1, 4, 8, 12]) {
			const truncatedBytes = fullBytes.subarray(0, fullBytes.length - stripBytes)
			const truncatedPayload: IEncryptedPayload = {
				...encrypted,
				ciphertext: truncatedBytes.toString('base64'),
				tag: undefined
			}

			let errorCaught: any = null
			try {
				await provider.decrypt(truncatedPayload)
			} catch (err) {
				errorCaught = err
			}

			expect(errorCaught).not.toBeNull()
			expect(isAuthOrDecryptionError(errorCaught)).toBe(true)
		}
	})

	it('rejects combined format ciphertext that is shorter than 16 bytes', async () => {
		const encrypted = await provider.encrypt({ test: true })

		for (const shortLen of [0, 4, 8, 12, 15]) {
			const shortBytes = Buffer.alloc(shortLen, 0xaa)
			const shortPayload: IEncryptedPayload = {
				...encrypted,
				ciphertext: shortBytes.toString('base64'),
				tag: undefined
			}

			await expect(provider.decrypt(shortPayload)).rejects.toThrow(
				/Ciphertext too short to contain authentication tag/
			)
			expect(() => provider.decryptSync(shortPayload)).toThrow(
				/Ciphertext too short to contain authentication tag/
			)
		}
	})

	it('rejects field-level and account-key decrypt paths when tag is truncated', async () => {
		// 1. Field-level encryption path
		const patientRecord = {
			id: 'patient-42',
			name: 'John Doe',
			ssn: '000-12-3456'
		}
		const encryptedRecord = await provider.encrypt(patientRecord, { fields: ['ssn'] })
		expect(encryptedRecord.ssn.__encrypted).toBe(true)

		// Corrupt / truncate the field's tag
		const ssnBytes = Buffer.from(encryptedRecord.ssn.ciphertext, 'base64')
		const truncatedFieldBytes = ssnBytes.subarray(0, ssnBytes.length - 6)
		const forgedRecord = {
			...encryptedRecord,
			ssn: {
				...encryptedRecord.ssn,
				ciphertext: truncatedFieldBytes.toString('base64')
			}
		}

		let fieldError: any = null
		try {
			await provider.decrypt(forgedRecord, { fields: ['ssn'] })
		} catch (err) {
			fieldError = err
		}
		expect(fieldError).not.toBeNull()
		expect(isAuthOrDecryptionError(fieldError)).toBe(true)

		// 2. Account-key / kid envelope path
		const accountPayload = { tenantId: 'tenant-omega', secretToken: 'TOK-9988' }
		const encryptedWithKid = await provider.encrypt(accountPayload, { kid: 'key-rot-2026' })
		expect(encryptedWithKid.kid).toBe('key-rot-2026')

		const kidBytes = Buffer.from(encryptedWithKid.ciphertext, 'base64')
		const truncatedKidBytes = kidBytes.subarray(0, kidBytes.length - 8)
		const forgedKidPayload: IEncryptedPayload = {
			...encryptedWithKid,
			ciphertext: truncatedKidBytes.toString('base64')
		}

		let kidError: any = null
		try {
			await provider.decrypt(forgedKidPayload)
		} catch (err) {
			kidError = err
		}
		expect(kidError).not.toBeNull()
		expect(isAuthOrDecryptionError(kidError)).toBe(true)
	})

	it('ensures legacy-AAD fallback does not accept truncated-tag payloads', async () => {
		const doc = { id: 'doc-101', sensitiveNotes: 'Clinical evaluation notes' }
		// Encrypt in field mode (binds AAD to record ID + field name)
		const encryptedDoc = await provider.encrypt(doc, { fields: ['sensitiveNotes'] })

		// Separate field ciphertext from tag
		const fullBytes = Buffer.from(encryptedDoc.sensitiveNotes.ciphertext, 'base64')
		const ctOnly = fullBytes.subarray(0, fullBytes.length - 16)

		// Truncate tag to 8 bytes
		const badTag = fullBytes.subarray(fullBytes.length - 16, fullBytes.length - 8)
		const forgedDoc = {
			...encryptedDoc,
			sensitiveNotes: {
				...encryptedDoc.sensitiveNotes,
				ciphertext: ctOnly.toString('base64'),
				tag: badTag.toString('base64')
			}
		}

		// Decrypting must throw rather than fall back to legacy format and succeed
		await expect(provider.decrypt(forgedDoc, { fields: ['sensitiveNotes'] })).rejects.toThrow(
			/Authentication tag must be exactly 16 bytes/
		)
	})

	it('enforces cross-runtime tag validation between Node and WebCrypto', async () => {
		const secretMessage = { memo: 'Cross-runtime interoperability validation' }

		// A. WebCrypto encrypts -> Node decrypts with truncated tag
		const webEncrypted = await webCryptoProvider.encrypt(secretMessage)
		const webBytes = Buffer.from(webEncrypted.ciphertext, 'base64')
		const webTruncated = webBytes.subarray(0, webBytes.length - 4)

		const forgedForNode: IEncryptedPayload = {
			...webEncrypted,
			ciphertext: webTruncated.toString('base64')
		}
		let nodeErr: any = null
		try {
			await provider.decrypt(forgedForNode)
		} catch (err) {
			nodeErr = err
		}
		expect(nodeErr).not.toBeNull()
		expect(isAuthOrDecryptionError(nodeErr)).toBe(true)

		// B. Node encrypts -> WebCrypto decrypts with truncated tag
		const nodeEncrypted = await provider.encrypt(secretMessage)
		const nodeBytes = Buffer.from(nodeEncrypted.ciphertext, 'base64')
		const nodeTruncated = nodeBytes.subarray(0, nodeBytes.length - 4)

		const forgedForWeb: IEncryptedPayload = {
			...nodeEncrypted,
			ciphertext: nodeTruncated.toString('base64')
		}
		let webErr: any = null
		try {
			await webCryptoProvider.decrypt(forgedForWeb)
		} catch (err) {
			webErr = err
		}
		expect(webErr).not.toBeNull()
		expect(isAuthOrDecryptionError(webErr)).toBe(true)
	})

	it('verifies explicit authTagLength: 16 on crypto.createDecipheriv calls', async () => {
		const payload = { auditLogId: 'AUDIT-44321', action: 'ADMIN_LOGIN' }
		const encrypted = await provider.encrypt(payload)

		createDecipherivSpy.mockClear()
		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual(payload)

		expect(createDecipherivSpy).toHaveBeenCalled()
		// Find decipher call with aes-256-gcm
		const gcmCall = createDecipherivSpy.mock.calls.find(call => call[0] === 'aes-256-gcm')
		expect(gcmCall).toBeDefined()
		// 4th argument is CipherCCMOptions or { authTagLength: 16 }
		const optionsArg = gcmCall?.[3]
		expect(optionsArg).toEqual(expect.objectContaining({ authTagLength: 16 }))
	})
})
