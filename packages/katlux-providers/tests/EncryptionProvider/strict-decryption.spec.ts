import { describe, it, expect, vi } from 'vitest'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { DECRYPT_ERROR_SENTINEL } from '#providers/EncryptionProvider/types'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

describe('Strict Decryption Mode, Algorithm Whitelisting & Per-Field Error Reporting (TASK-029-2)', () => {
	const secretPass = 'Tenant-Master-Key-Super-Secret-2026!'

	it('flags plain unencrypted values in configured fields as security violations in strict mode', async () => {
		const provider = new CWebCryptoEncryptionProvider(secretPass)

		// Attacker directly injects unencrypted plaintext into 'taxId'
		const recordWithInjectedPlaintext = {
			id: 'rec-attacker-001',
			name: 'Alice Corp',
			taxId: 'US-999-00-1111' // unencrypted plaintext in encrypted field
		}

		// When strict is false (legacy behavior): passes through
		const legacyResult = await provider.decrypt(recordWithInjectedPlaintext, {
			fields: ['taxId'],
			strict: false
		})
		expect(legacyResult.taxId).toBe('US-999-00-1111')

		// When strict is true: unencrypted plaintext MUST trigger an error
		await expect(
			provider.decrypt(recordWithInjectedPlaintext, {
				fields: ['taxId'],
				strict: true
			})
		).rejects.toThrow(/Strict decryption violation: field 'taxId' contains unencrypted plaintext/)
	})

	it('rejects envelope immediately if alg is not in allowedAlgorithms', async () => {
		const provider = new CWebCryptoEncryptionProvider(secretPass)

		// Create a mock envelope claiming an unsupported or downgraded algorithm
		const forgedEnvelope = {
			__encrypted: true,
			alg: 'AES-CBC',
			ciphertext: 'dGVzdC1mb3JnZWQtY2lwaGVydGV4dA==',
			iv: 'MDEyMzQ1Njc4OWFi'
		}

		// Rejects when allowedAlgorithms restricts to AES-GCM
		await expect(
			provider.decrypt(forgedEnvelope, {
				allowedAlgorithms: ['AES-GCM']
			})
		).rejects.toThrow(/Algorithm mismatch: algorithm 'AES-CBC' is not in allowedAlgorithms/)

		// Rejects in strict mode by default (default whitelist is ['AES-GCM'])
		await expect(
			provider.decrypt(forgedEnvelope, {
				strict: true
			})
		).rejects.toThrow(/Algorithm mismatch: algorithm 'AES-CBC' is not in allowedAlgorithms/)
	})

	it('rejects envelope immediately if kid is not in allowedKids', async () => {
		const provider = new CWebCryptoEncryptionProvider(secretPass)

		const envelopeWithUnauthorizedKid = {
			__encrypted: true,
			alg: 'AES-GCM',
			kid: 'untrusted-rogue-key-id',
			ciphertext: 'dGVzdC1jaXBoZXJ0ZXh0',
			iv: 'MDEyMzQ1Njc4OWFi'
		}

		await expect(
			provider.decrypt(envelopeWithUnauthorizedKid, {
				allowedKids: ['authorized-master-key-v1']
			})
		).rejects.toThrow(/Unauthorized key: kid 'untrusted-rogue-key-id' is not in allowedKids/)
	})

	it('invokes per-field onDecryptError callback with accurate metadata { record, field, value, error, index }', async () => {
		const provider = new CWebCryptoEncryptionProvider(secretPass)

		const genuineEncrypted = await provider.encrypt({ id: 1, salary: '100,000 USD' }, { fields: ['salary'] })
		const rows = [
			{ id: 1, salary: (genuineEncrypted as any).salary }, // valid row
			{ id: 2, salary: 'INJECTED-PLAINTEXT-SALARY' }, // plaintext injection
			{
				id: 3,
				salary: {
					__encrypted: true,
					alg: 'AES-CBC', // disallowed alg
					ciphertext: 'fake',
					iv: 'fake'
				}
			}
		]

		const errorHandler = vi.fn((info) => {
			if (info.field === 'salary') {
				return DECRYPT_ERROR_SENTINEL
			}
			return null
		})

		const decryptedRows = await provider.decrypt(rows, {
			fields: ['salary'],
			strict: true,
			allowedAlgorithms: ['AES-GCM'],
			onDecryptError: errorHandler
		})

		// Error handler should be called twice (index 1 and index 2)
		expect(errorHandler).toHaveBeenCalledTimes(2)

		// First failure: plaintext injection at row index 1
		expect(errorHandler).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				field: 'salary',
				value: 'INJECTED-PLAINTEXT-SALARY',
				index: 1
			})
		)
		expect(errorHandler.mock.calls[0][0].error.message).toContain('Strict decryption violation')

		// Second failure: algorithm mismatch at row index 2
		expect(errorHandler).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				field: 'salary',
				index: 2
			})
		)
		expect(errorHandler.mock.calls[1][0].error.message).toContain('Algorithm mismatch')

		// Results:
		expect(decryptedRows[0].salary).toBe('100,000 USD')
		expect(decryptedRows[1].salary).toBe(DECRYPT_ERROR_SENTINEL)
		expect(decryptedRows[2].salary).toBe(DECRYPT_ERROR_SENTINEL)

		// Error metadata attached to each affected row
		expect(decryptedRows[1].__decryptErrors?.salary).toBeDefined()
		expect(decryptedRows[2].__decryptErrors?.salary).toBeDefined()
		expect(decryptedRows[0].__decryptErrors).toBeUndefined()
	})

	it('supports string and boolean onDecryptError values as fallback markers', async () => {
		const provider = new CWebCryptoEncryptionProvider(secretPass)

		const row = {
			id: 'user-42',
			secretNote: 'unencrypted note'
		}

		// onDecryptError: true -> defaults to '[⚠ Decryption Error]'
		const resWithTrue = await provider.decrypt(row, {
			fields: ['secretNote'],
			strict: true,
			onDecryptError: true
		})
		expect(resWithTrue.secretNote).toBe('[⚠ Decryption Error]')
		expect(resWithTrue.__decryptErrors?.secretNote).toBeDefined()

		// onDecryptError: '[REDACTED]' -> custom string
		const resWithString = await provider.decrypt(row, {
			fields: ['secretNote'],
			strict: true,
			onDecryptError: '[REDACTED]'
		})
		expect(resWithString.secretNote).toBe('[REDACTED]')
		expect(resWithString.__decryptErrors?.secretNote).toBeDefined()
	})

	it('allows onDecryptError callback to rethrow error for fail-fast behavior', async () => {
		const provider = new CWebCryptoEncryptionProvider(secretPass)

		const row = {
			id: 'user-99',
			taxId: 'plain-tax'
		}

		await expect(
			provider.decrypt(row, {
				fields: ['taxId'],
				strict: true,
				onDecryptError: ({ error }) => {
					throw error
				}
			})
		).rejects.toThrow(/Strict decryption violation/)
	})

	it('handles tampered cells in CFlatClientDataProvider without crashing valid rows', async () => {
		const clientDataProvider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretPass,
				fields: ['ssn'],
				strict: true,
				onDecryptError: true // Safe fallback mode
			}
		})

		const rawRows = [
			{ id: 'r1', ssn: '111-11-1111' },
			{ id: 'r2', ssn: '222-22-2222' },
			{ id: 'r3', ssn: '333-33-3333' }
		]

		await clientDataProvider.setData(rawRows)

		// Attacker tampers in-memory data:
		// 1. Corrupt row 2 ciphertext
		const row2Env = (clientDataProvider.allData[1] as any).ssn
		;(clientDataProvider.allData[1] as any).ssn = {
			...row2Env,
			ciphertext: 'AAAAAAAA' + row2Env.ciphertext.slice(8)
		}

		// 2. Inject unencrypted plaintext in row 3
		;(clientDataProvider.allData[2] as any).ssn = '333-PLAINTEXT-INJECTION'

		clientDataProvider.updateMap()
		await clientDataProvider.loadPageData()

		// Provider should NOT crash!
		expect(clientDataProvider.error).toBeNull()

		const page = clientDataProvider.pageData
		expect(page.length).toBe(3)

		// Row 1: decrypted successfully
		expect(page[0].ssn).toBe('111-11-1111')
		expect(page[0].__decryptErrors).toBeUndefined()

		// Row 2: tampered ciphertext marked with safe placeholder
		expect(page[1].ssn).toBe('[⚠ Decryption Error]')
		expect((page[1].__decryptErrors as Record<string, unknown> | undefined)?.ssn).toBeDefined()

		// Row 3: injected plaintext marked with safe placeholder
		expect(page[2].ssn).toBe('[⚠ Decryption Error]')
		expect((page[2].__decryptErrors as Record<string, unknown> | undefined)?.ssn).toBeDefined()
	})

	describe('BUG-025: Strict Mode AAD Enforcement & Prevention of Attacker aad: false Bypass', () => {
		it('rejects envelope with aad: false when strict: true and AAD is expected (WebCrypto)', async () => {
			const provider = new CWebCryptoEncryptionProvider(secretPass)

			// Legitimate envelope generated without AAD
			const unboundEnvelope = await provider.encryptValue('unbound-secret-payload', {
				bindRequestContextAad: false
			})

			// Attacker explicitly sets aad = false to attempt bypassing AAD check
			const forgedEnvelope = {
				...unboundEnvelope,
				aad: false
			}

			// Decrypting with expected AAD and strict: true MUST reject with ERR_STRICT_AAD_VIOLATION
			await expect(
				provider.decrypt(forgedEnvelope, {
					strict: true,
					aad: 'tenant-secure-boundary'
				})
			).rejects.toThrow(/ERR_STRICT_AAD_VIOLATION/)

			// Decrypting with bindRequestContextAad and strict: true MUST reject with ERR_STRICT_AAD_VIOLATION
			await expect(
				provider.decrypt(forgedEnvelope, {
					strict: true,
					bindRequestContextAad: true,
					url: '/api/secure-action',
					method: 'POST'
				})
			).rejects.toThrow(/ERR_STRICT_AAD_VIOLATION/)
		})

		it('rejects record field envelope with aad: false in strict mode and reports to onDecryptError', async () => {
			const provider = new CWebCryptoEncryptionProvider(secretPass)

			const rawEnvelope = await provider.encryptValue('super-secret-pii', {
				bindRequestContextAad: false
			})

			// Attacker sets aad: false in field envelope
			const record = {
				id: 'rec-007',
				salary: {
					...rawEnvelope,
					aad: false
				}
			}

			// Without errorHandler: throws ERR_STRICT_AAD_VIOLATION
			await expect(
				provider.decrypt(record, {
					fields: ['salary'],
					strict: true
				})
			).rejects.toThrow(/ERR_STRICT_AAD_VIOLATION/)

			// With errorHandler: captures ERR_STRICT_AAD_VIOLATION
			const errorHandler = vi.fn((_info) => DECRYPT_ERROR_SENTINEL)
			const decryptedRecord = await provider.decrypt(record, {
				fields: ['salary'],
				strict: true,
				onDecryptError: errorHandler
			})

			expect(errorHandler).toHaveBeenCalledTimes(1)
			expect(errorHandler.mock.calls[0][0].error.message).toContain('ERR_STRICT_AAD_VIOLATION')
			expect(decryptedRecord.salary).toBe(DECRYPT_ERROR_SENTINEL)
		})

		it('rejects envelope claiming aad: true when caller provides no AAD under strict mode', async () => {
			const provider = new CWebCryptoEncryptionProvider(secretPass)

			const boundEnvelope = await provider.encryptValue('confidential', {
				aad: 'mandatory-aad'
			})
			expect(boundEnvelope.aad).toBe(true)

			// Strict caller omitted AAD: rejects with ERR_STRICT_AAD_VIOLATION
			await expect(
				provider.decrypt(boundEnvelope, {
					strict: true
				})
			).rejects.toThrow(/ERR_STRICT_AAD_VIOLATION/)
		})

		it('rejects envelope with aad: false in NodeCrypto provider (async and sync)', async () => {
			const nodeProvider = new CNodeCryptoEncryptionProvider(secretPass)

			const unboundEnvelope = nodeProvider.encryptValueSync('node-unbound-secret', {
				bindRequestContextAad: false
			})

			const forgedEnvelope = {
				...unboundEnvelope,
				aad: false
			}

			// Async decrypt rejects
			await expect(
				nodeProvider.decrypt(forgedEnvelope, {
					strict: true,
					aad: 'node-aad-context'
				})
			).rejects.toThrow(/ERR_STRICT_AAD_VIOLATION/)

			// Sync decrypt rejects
			expect(() => {
				nodeProvider.decryptSync(forgedEnvelope, {
					strict: true,
					aad: 'node-aad-context'
				})
			}).toThrow(/ERR_STRICT_AAD_VIOLATION/)
		})

		it('NodeCrypto does not execute fallback paths when strict: true', async () => {
			const nodeProvider = new CNodeCryptoEncryptionProvider(secretPass)

			// Encrypt record with field AAD
			const record = { id: 'u1', ssn: '000-11-2222' }
			const encrypted = nodeProvider.encryptSync(record, {
				fields: ['ssn']
			})

			// Swapping ID under strict: true must fail and not fall back
			const tampered = { id: 'u2', ssn: encrypted.ssn }
			expect(() => {
				nodeProvider.decryptSync(tampered, {
					fields: ['ssn'],
					strict: true
				})
			}).toThrow()

			await expect(
				nodeProvider.decrypt(tampered, {
					fields: ['ssn'],
					strict: true
				})
			).rejects.toThrow()
		})
	})
})

