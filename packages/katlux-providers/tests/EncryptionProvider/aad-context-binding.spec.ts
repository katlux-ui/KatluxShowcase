import { describe, it, expect, beforeEach } from 'vitest'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'

describe('Context-Bound AEAD & Dynamic AAD Extensions (TASK-029-1)', () => {
	const passphrase = 'test-context-bound-aad-secret-2026'

	describe('CWebCryptoEncryptionProvider', () => {
		let provider: CWebCryptoEncryptionProvider

		beforeEach(() => {
			provider = new CWebCryptoEncryptionProvider(passphrase, { kdf: 'pbkdf2', kdfIterations: 1000 })
		})

		it('successfully round-trips field encryption with aadFields', async () => {
			const record = {
				id: 'rec-101',
				contact_id: 'contact-abc',
				contact_type: 'email',
				version: 1,
				email: 'alice@example.com',
				address: '123 Wonderland Ave'
			}

			const encrypted = await provider.encrypt(record, {
				fields: ['email', 'address'],
				aadFields: ['contact_id', 'contact_type', 'version']
			})

			expect(encrypted.email.__encrypted).toBe(true)
			expect(encrypted.address.__encrypted).toBe(true)
			expect(encrypted.contact_id).toBe('contact-abc')

			const decrypted = await provider.decrypt(encrypted, {
				fields: ['email', 'address'],
				aadFields: ['contact_id', 'contact_type', 'version']
			})

			expect(decrypted.email).toBe('alice@example.com')
			expect(decrypted.address).toBe('123 Wonderland Ave')
		})

		it('detects moving child rows attack (modifying foreign key contact_id fails decryption)', async () => {
			const record = {
				id: 'address-row-1',
				contact_id: 'user-alice-123',
				street: '456 Elm Street'
			}

			const encrypted = await provider.encrypt(record, {
				fields: ['street'],
				aadFields: ['contact_id']
			})

			// Rogue-admin moves child row to Bob by tampering with foreign key
			const tamperedRecord = {
				...encrypted,
				contact_id: 'user-bob-999'
			}

			await expect(
				provider.decrypt(tamperedRecord, {
					fields: ['street'],
					aadFields: ['contact_id']
				})
			).rejects.toThrow()
		})

		it('detects tampering with plaintext sibling columns (swapping contact_type fails decryption)', async () => {
			const record = {
				id: 'contact-row-2',
				contact_type_id: 1, // 1 = email, 2 = phone
				value: 'alice@securesuite.io'
			}

			const encrypted = await provider.encrypt(record, {
				fields: ['value'],
				aadFields: ['contact_type_id']
			})

			// Attacker swaps contact_type_id to 2 (interpreting email as phone)
			const tamperedRecord = {
				...encrypted,
				contact_type_id: 2
			}

			await expect(
				provider.decrypt(tamperedRecord, {
					fields: ['value'],
					aadFields: ['contact_type_id']
				})
			).rejects.toThrow()
		})

		it('detects ciphertext version mixing (rollback attack on row version fails decryption)', async () => {
			const recordV1 = {
				id: 'profile-7',
				version: 1,
				tax_id: 'TAX-OLD-1111'
			}
			const encryptedV1 = await provider.encrypt(recordV1, {
				fields: ['tax_id'],
				aadFields: ['version']
			})

			const recordV2 = {
				id: 'profile-7',
				version: 2,
				tax_id: 'TAX-NEW-2222'
			}
			const encryptedV2 = await provider.encrypt(recordV2, {
				fields: ['tax_id'],
				aadFields: ['version']
			})

			// Current database row has version 2, but rogue admin injects older ciphertext for tax_id
			const mixedRecord = {
				id: 'profile-7',
				version: 2,
				tax_id: encryptedV1.tax_id // older ciphertext
			}

			await expect(
				provider.decrypt(mixedRecord, {
					fields: ['tax_id'],
					aadFields: ['version']
				})
			).rejects.toThrow()

			// Legitimate current record decrypts successfully
			const validV2 = await provider.decrypt(encryptedV2, {
				fields: ['tax_id'],
				aadFields: ['version']
			})
			expect(validV2.tax_id).toBe('TAX-NEW-2222')
		})

		it('sorts aadFields deterministically regardless of declaration order', async () => {
			const record = {
				id: 'doc-1',
				zeta: 'Z',
				alpha: 'A',
				mid: 'M',
				secret: 'classified-data'
			}

			// Encrypt with order: ['zeta', 'alpha', 'mid']
			const enc1 = await provider.encrypt(record, {
				fields: ['secret'],
				aadFields: ['zeta', 'alpha', 'mid']
			})

			// Decrypt with reverse order: ['alpha', 'mid', 'zeta']
			const dec1 = await provider.decrypt(enc1, {
				fields: ['secret'],
				aadFields: ['alpha', 'mid', 'zeta']
			})

			expect(dec1.secret).toBe('classified-data')
		})

		it('supports dynamic aad callback function (record, field) => string', async () => {
			const record = {
				id: 'emp-500',
				department: 'Engineering',
				salary: '$150,000'
			}

			const aadCallback = (r: any, f: string) => `dept:${r.department}|field:${f}`

			const encrypted = await provider.encrypt(record, {
				fields: ['salary'],
				aad: aadCallback
			})

			const decrypted = await provider.decrypt(encrypted, {
				fields: ['salary'],
				aad: aadCallback
			})
			expect(decrypted.salary).toBe('$150,000')

			// Tamper with department used in dynamic callback
			const tampered = {
				...encrypted,
				department: 'HumanResources'
			}

			await expect(
				provider.decrypt(tampered, {
					fields: ['salary'],
					aad: aadCallback
				})
			).rejects.toThrow()
		})

		it('correctly handles baseAad in combination with aadFields', async () => {
			const record = {
				id: 'org-order-99',
				status: 'COMPLETED',
				amount: '$499.00'
			}

			const encrypted = await provider.encrypt(record, {
				fields: ['amount'],
				baseAad: 'tenant:eu-west-1',
				aadFields: ['status']
			})

			const decrypted = await provider.decrypt(encrypted, {
				fields: ['amount'],
				baseAad: 'tenant:eu-west-1',
				aadFields: ['status']
			})
			expect(decrypted.amount).toBe('$499.00')

			// Wrong baseAad tenant fails decryption
			await expect(
				provider.decrypt(encrypted, {
					fields: ['amount'],
					baseAad: 'tenant:us-east-1',
					aadFields: ['status']
				})
			).rejects.toThrow()
		})

		it('correctly serializes diverse data types in aadFields (null, false, 0, objects)', async () => {
			const record = {
				id: 'edge-case-row',
				is_active: false,
				count: 0,
				meta: null,
				tags: ['audit', 'fin'],
				secret: 'edge-value'
			}

			const encrypted = await provider.encrypt(record, {
				fields: ['secret'],
				aadFields: ['is_active', 'count', 'meta', 'tags']
			})

			const decrypted = await provider.decrypt(encrypted, {
				fields: ['secret'],
				aadFields: ['is_active', 'count', 'meta', 'tags']
			})
			expect(decrypted.secret).toBe('edge-value')

			// Mutating count: 0 to count: 1 fails
			const tamperedCount = { ...encrypted, count: 1 }
			await expect(
				provider.decrypt(tamperedCount, {
					fields: ['secret'],
					aadFields: ['is_active', 'count', 'meta', 'tags']
				})
			).rejects.toThrow()

			// Mutating is_active: false to true fails
			const tamperedActive = { ...encrypted, is_active: true }
			await expect(
				provider.decrypt(tamperedActive, {
					fields: ['secret'],
					aadFields: ['is_active', 'count', 'meta', 'tags']
				})
			).rejects.toThrow()
		})

		it('works seamlessly across arrays of records (table batch mode)', async () => {
			const rows = [
				{ id: 'row-1', tenant_id: 10, note: 'Row 1 secret' },
				{ id: 'row-2', tenant_id: 10, note: 'Row 2 secret' },
				{ id: 'row-3', tenant_id: 20, note: 'Row 3 secret' }
			]

			const encryptedRows = await provider.encrypt(rows, {
				fields: ['note'],
				aadFields: ['tenant_id']
			})

			expect(encryptedRows.length).toBe(3)
			expect(encryptedRows[0].note.__encrypted).toBe(true)
			expect(encryptedRows[1].note.__encrypted).toBe(true)

			const decryptedRows = await provider.decrypt(encryptedRows, {
				fields: ['note'],
				aadFields: ['tenant_id']
			})

			expect(decryptedRows[0].note).toBe('Row 1 secret')
			expect(decryptedRows[1].note).toBe('Row 2 secret')
			expect(decryptedRows[2].note).toBe('Row 3 secret')

			// Tamper tenant_id on row 2
			const tamperedBatch = [
				{ ...encryptedRows[0] },
				{ ...encryptedRows[1], tenant_id: 99 },
				{ ...encryptedRows[2] }
			]

			await expect(
				provider.decrypt(tamperedBatch, {
					fields: ['note'],
					aadFields: ['tenant_id']
				})
			).rejects.toThrow()
		})

		it('preserves backward compatibility when neither aadFields nor dynamic callback is used', async () => {
			const record = {
				id: 'legacy-row',
				ssn: '123-45-6789'
			}

			const enc = await provider.encrypt(record, {
				fields: ['ssn'],
				aad: 'static-aad-token'
			})

			const dec = await provider.decrypt(enc, {
				fields: ['ssn'],
				aad: 'static-aad-token'
			})

			expect(dec.ssn).toBe('123-45-6789')
		})
	})

	describe('CNodeCryptoEncryptionProvider', () => {
		let nodeProvider: CNodeCryptoEncryptionProvider

		beforeEach(() => {
			nodeProvider = new CNodeCryptoEncryptionProvider(passphrase, { kdf: 'pbkdf2', kdfIterations: 1000 })
		})

		it('supports aadFields in synchronous Node crypto operations', () => {
			const record = {
				id: 'node-rec-1',
				account_id: 'acc-777',
				balance: '1,200.50'
			}

			const encrypted = nodeProvider.encryptSync(record, {
				fields: ['balance'],
				aadFields: ['account_id']
			})

			expect(encrypted.balance.__encrypted).toBe(true)

			const decrypted = nodeProvider.decryptSync(encrypted, {
				fields: ['balance'],
				aadFields: ['account_id']
			})
			expect(decrypted.balance).toBe('1,200.50')

			// Changing account_id fails
			const tampered = { ...encrypted, account_id: 'acc-888' }
			expect(() => {
				nodeProvider.decryptSync(tampered, {
					fields: ['balance'],
					aadFields: ['account_id']
				})
			}).toThrow()
		})

		it('supports dynamic aad callback in Node crypto async and sync operations', async () => {
			const record = {
				id: 'node-rec-2',
				workspace: 'ws-primary',
				token: 'node-secret-jwt'
			}

			const aadFn = (r: any) => `workspace:${r.workspace}`

			const enc = await nodeProvider.encrypt(record, {
				fields: ['token'],
				aad: aadFn
			})

			const dec = await nodeProvider.decrypt(enc, {
				fields: ['token'],
				aad: aadFn
			})
			expect(dec.token).toBe('node-secret-jwt')

			const tampered = { ...enc, workspace: 'ws-secondary' }
			await expect(
				nodeProvider.decrypt(tampered, {
					fields: ['token'],
					aad: aadFn
				})
			).rejects.toThrow()
		})
	})

	describe('CFlatClientDataProvider Integration', () => {
		it('preserves and enforces aadFields during provider setData() and pagination', async () => {
			const { CFlatClientDataProvider } = await import('#providers/DataProvider/CFlatClientDataProvider')
			const rawEmployees = [
				{ id: 1, org_id: 'org-1', department: 'sales', bonus: '$5,000' },
				{ id: 2, org_id: 'org-1', department: 'eng', bonus: '$12,000' }
			]

			const clientDataProvider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: passphrase,
					kdf: 'pbkdf2',
					kdfIterations: 1000,
					fields: ['bonus'],
					aadFields: ['org_id', 'department']
				}
			})

			await clientDataProvider.setData(rawEmployees)

			// 1. In-memory allData holds encrypted bonus
			expect((clientDataProvider.allData[0] as any).bonus.__encrypted).toBe(true)

			// 2. pageData is decrypted properly
			expect((clientDataProvider.pageData[0] as any).bonus).toBe('$5,000')
			expect((clientDataProvider.pageData[1] as any).bonus).toBe('$12,000')

			// 3. Tampering with in-memory department or org_id causes decryption failure
			await (globalThis as any).allowExpectedWarnings(async () => {
				;(clientDataProvider.allData[0] as any).org_id = 'org-evil'
				clientDataProvider.updateMap()
				await clientDataProvider.loadPageData()
				expect(clientDataProvider.error).toBeTruthy()
			})
		})
	})
})
