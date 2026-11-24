import { describe, it, expect } from 'vitest'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import { CRSAEncryptionProvider } from '../../services/EncryptionProvider/CRSAEncryptionProvider'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { getSubtleCrypto } from '../../services/EncryptionProvider/cryptoUtils'

describe('Multi-User Multi-Tenant Envelope Encryption', () => {
	it('allows User A to insert and User B to view under the same Account using Envelope Encryption', async () => {
		// 1. Setup Users: User A (Admin) and User B (Member), each with their own RSA key pair
		const userAPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		const userBPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		const userCPair = await CRSAEncryptionProvider.generateKeyPair(2048) // Unauthorized User C

		// 2. Setup Account: User A creates an Account and generates the Account Data Encryption Key (ADEK)
		const accountADEK = await CKeyManager.generateAccountDataKey(256, true)
		expect(accountADEK).toBeDefined()
		expect(accountADEK.algorithm.name).toBe('AES-GCM')

		// 3. User A wraps the Account ADEK for User A and User B (stored in role map table)
		const wrappedAdekForUserA = await CKeyManager.wrapAccountKeyForUser(accountADEK, userAPair.publicKey)
		const wrappedAdekForUserB = await CKeyManager.wrapAccountKeyForUser(accountADEK, userBPair.publicKey)

		expect(typeof wrappedAdekForUserA).toBe('string')
		expect(typeof wrappedAdekForUserB).toBe('string')
		expect(wrappedAdekForUserA).not.toBe(wrappedAdekForUserB) // Different ciphertexts because public keys differ

		// Simulate the Role Map database table:
		const roleMapTable: Record<string, { role: string; wrappedAdek: string }> = {
			'user-a': { role: 'admin', wrappedAdek: wrappedAdekForUserA },
			'user-b': { role: 'viewer', wrappedAdek: wrappedAdekForUserB }
		}

		// 4. User A logs in, unwraps the ADEK using User A's private key, and inserts a sensitive record
		const userARow = roleMapTable['user-a']
		const userAUnwrappedADEK = await CKeyManager.unwrapAccountKeyForUser(userARow.wrappedAdek, userAPair.privateKey)
		expect(userAUnwrappedADEK.algorithm.name).toBe('AES-GCM')
		expect(userAUnwrappedADEK.extractable).toBe(false)

		const userAProvider = new CWebCryptoEncryptionProvider(userAUnwrappedADEK)

		const customerData = {
			id: 'cust-uuid-101',
			accountId: 'acc-uuid-42',
			fullName: 'Jane Doe',
			taxIdentifier: 'TR-987654321',
			annualIncome: 125000,
			isVip: true
		}

		// User A encrypts only GDPR-sensitive fields (strict whitelist)
		const encryptedCustomerRecord = await userAProvider.encrypt(customerData, {
			fields: ['taxIdentifier', 'annualIncome']
		})

		// Verify on-wire / at-rest properties
		expect(encryptedCustomerRecord.id).toBe('cust-uuid-101') // Plaintext for WHERE id = ?
		expect(encryptedCustomerRecord.accountId).toBe('acc-uuid-42') // Plaintext for foreign keys & tenant joins
		expect(encryptedCustomerRecord.fullName).toBe('Jane Doe')
		expect(encryptedCustomerRecord.isVip).toBe(true)
		expect(encryptedCustomerRecord.taxIdentifier.__encrypted).toBe(true)
		expect(encryptedCustomerRecord.annualIncome.__encrypted).toBe(true)

		// 5. User B logs in, unwraps the ADEK using User B's private key, and reads the record
		const userBRow = roleMapTable['user-b']
		const userBUnwrappedADEK = await CKeyManager.unwrapAccountKeyForUser(userBRow.wrappedAdek, userBPair.privateKey)
		expect(userBUnwrappedADEK.algorithm.name).toBe('AES-GCM')
		expect(userBUnwrappedADEK.extractable).toBe(false)

		const userBProvider = new CWebCryptoEncryptionProvider(userBUnwrappedADEK)

		const decryptedCustomerRecord = await userBProvider.decrypt(encryptedCustomerRecord, {
			fields: ['taxIdentifier', 'annualIncome']
		})

		// Verify 100% data fidelity for User B
		expect(decryptedCustomerRecord.id).toBe('cust-uuid-101')
		expect(decryptedCustomerRecord.accountId).toBe('acc-uuid-42')
		expect(decryptedCustomerRecord.fullName).toBe('Jane Doe')
		expect(decryptedCustomerRecord.taxIdentifier).toBe('TR-987654321')
		expect(decryptedCustomerRecord.annualIncome).toBe(125000)
		expect(decryptedCustomerRecord.isVip).toBe(true)

		// 6. User B now inserts / updates an existing or new record with their unwrapped key
		const updatedData = {
			...decryptedCustomerRecord,
			annualIncome: 130000
		}
		const updatedEncryptedRecord = await userBProvider.encrypt(updatedData, {
			fields: ['taxIdentifier', 'annualIncome']
		})
		expect(updatedEncryptedRecord.annualIncome.__encrypted).toBe(true)

		// 7. User A can seamlessly read User B's update
		const userAReadUpdate = await userAProvider.decrypt(updatedEncryptedRecord, {
			fields: ['taxIdentifier', 'annualIncome']
		})
		expect(userAReadUpdate.annualIncome).toBe(130000)

		// 8. Unauthorized User C attempts to unwrap User A or User B's wrapped ADEK
		await expect(
			CKeyManager.unwrapAccountKeyForUser(userARow.wrappedAdek, userCPair.privateKey)
		).rejects.toThrow()
	})

	describe('C4: Multi-User Security & Isolation Guards (TASK-025-4)', () => {
		it('enforces non-member read isolation: unauthorized user cannot unwrap ADEK or decrypt records', async () => {
			const userAPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const userCPair = await CRSAEncryptionProvider.generateKeyPair(2048) // Unauthorized User C

			const accountADEK = await CKeyManager.generateAccountDataKey(256, true)
			const wrappedAdekForUserA = await CKeyManager.wrapAccountKeyForUser(accountADEK, userAPair.publicKey)

			// 1. User C attempts to unwrap User A's wrapped ADEK with User C's private key
			await expect(
				CKeyManager.unwrapAccountKeyForUser(wrappedAdekForUserA, userCPair.privateKey)
			).rejects.toThrow()

			// 2. User A encrypts a sensitive record
			const userAUnwrapped = await CKeyManager.unwrapAccountKeyForUser(wrappedAdekForUserA, userAPair.privateKey)
			const userAProvider = new CWebCryptoEncryptionProvider(userAUnwrapped)
			const record = await userAProvider.encrypt(
				{ id: 'usr-isolated-1', ssn: '111-22-3333', salary: 100000 },
				{ fields: ['ssn', 'salary'] }
			)

			// 3. User C creates their own account key and provider, and attempts to decrypt User A's record
			const userCRogueKey = await CKeyManager.generateAccountDataKey(256, true)
			const userCProvider = new CWebCryptoEncryptionProvider(userCRogueKey)

			await expect(
				userCProvider.decrypt(record, { fields: ['ssn', 'salary'] })
			).rejects.toThrow()
		})

		it('enforces non-member write rejection: records forged by non-members using duplicate kid are rejected by genuine members', async () => {
			const userBPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const accountADEK = await CKeyManager.generateAccountDataKey(256, true)

			const wrappedAdekB = await CKeyManager.wrapAccountKeyForUser(accountADEK, userBPair.publicKey)
			const userBUnwrapped = await CKeyManager.unwrapAccountKeyForUser(wrappedAdekB, userBPair.privateKey)
			const userBProvider = new CWebCryptoEncryptionProvider(userBUnwrapped, { kid: 'acc-tenant-v1' })

			// Attacker User C generates rogue key but spoofs the exact same kid: 'acc-tenant-v1'
			const rogueKey = await CKeyManager.generateAccountDataKey(256, true)
			const rogueProvider = new CWebCryptoEncryptionProvider(rogueKey, { kid: 'acc-tenant-v1' })

			const forgedRecord = await rogueProvider.encrypt(
				{ id: 'rec-spoofed-1', ssn: '999-99-9999', notes: 'Forged data injected by non-member' },
				{ fields: ['ssn'], kid: 'acc-tenant-v1' }
			)

			// Member B must reject the forged ciphertext on decryption due to AES-GCM tag mismatch
			await expect(
				userBProvider.decrypt(forgedRecord, { fields: ['ssn'] })
			).rejects.toThrow(/Decryption failed|Authentication tag mismatch|tag/i)
		})

		it('enforces key rotation isolation for revoked members: revoked member cannot decrypt new records, and writes under revoked key are detected', async () => {
			const userAPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const userBPair = await CRSAEncryptionProvider.generateKeyPair(2048)

			// 1. Initial State: ADEK 1 (v1) shared with User A and User B
			const adekV1 = await CKeyManager.generateAccountDataKey(256, true)
			const wrappedV1ForA = await CKeyManager.wrapAccountKeyForUser(adekV1, userAPair.publicKey)
			const wrappedV1ForB = await CKeyManager.wrapAccountKeyForUser(adekV1, userBPair.publicKey)

			const userAKeyV1 = await CKeyManager.unwrapAccountKeyForUser(wrappedV1ForA, userAPair.privateKey)
			const userBKeyV1 = await CKeyManager.unwrapAccountKeyForUser(wrappedV1ForB, userBPair.privateKey)

			const providerAV1 = new CWebCryptoEncryptionProvider(userAKeyV1, { kid: 'acc-key-v1' })
			const providerBV1 = new CWebCryptoEncryptionProvider(userBKeyV1, { kid: 'acc-key-v1' })

			const historicalRecord = await providerAV1.encrypt(
				{ id: 'rec-hist-1', confidential: 'historical-secret-value' },
				{ fields: ['confidential'], kid: 'acc-key-v1' }
			)

			// 2. Revocation & Key Rotation: User B is revoked, Account rotates to ADEK 2 (v2), wrapped ONLY for User A
			const adekV2 = await CKeyManager.generateAccountDataKey(256, true)
			const wrappedV2ForA = await CKeyManager.wrapAccountKeyForUser(adekV2, userAPair.publicKey)
			// User B is revoked: no wrappedV2ForB exists in database

			const userAKeyV2 = await CKeyManager.unwrapAccountKeyForUser(wrappedV2ForA, userAPair.privateKey)
			const providerAV2 = new CWebCryptoEncryptionProvider(userAKeyV2, { kid: 'acc-key-v2' })

			const newlyEncryptedRecord = await providerAV2.encrypt(
				{ id: 'rec-new-2', confidential: 'post-revocation-secret-value' },
				{ fields: ['confidential'], kid: 'acc-key-v2' }
			)

			// (a) Revoked User B can still decrypt historical records encrypted under v1 key
			const decryptedHist = await providerBV1.decrypt(historicalRecord, { fields: ['confidential'] })
			expect(decryptedHist.confidential).toBe('historical-secret-value')

			// (b) Revoked User B CANNOT decrypt newly encrypted record encrypted under v2 key
			await expect(
				providerBV1.decrypt(newlyEncryptedRecord, { fields: ['confidential'] })
			).rejects.toThrow()

			// (c) If User B attempts to write a record with old v1 key, kid mismatch is detectable
			const staleRecordFromB = await providerBV1.encrypt(
				{ id: 'rec-stale-3', confidential: 'unauthorized-write-attempt' },
				{ fields: ['confidential'], kid: 'acc-key-v1' }
			)
			expect(staleRecordFromB.confidential.kid).toBe('acc-key-v1')
			expect(staleRecordFromB.confidential.kid).not.toBe('acc-key-v2')

			// Provider with active key v2 rejects decrypting data encrypted with v1 key
			await expect(
				providerAV2.decrypt(staleRecordFromB, { fields: ['confidential'] })
			).rejects.toThrow()
		})

		it('enforces cross-account tenant isolation: Account X cannot decrypt Account Y records despite colliding record IDs', async () => {
			const adekX = await CKeyManager.generateAccountDataKey(256, true)
			const adekY = await CKeyManager.generateAccountDataKey(256, true)

			const providerX = new CWebCryptoEncryptionProvider(adekX)
			const providerY = new CWebCryptoEncryptionProvider(adekY)

			const sharedId = 'colliding-record-id-888'
			const recordX = await providerX.encrypt(
				{ id: sharedId, confidentialInfo: 'Tenant-X-Confidential' },
				{ fields: ['confidentialInfo'], aad: 'tenant:account-X' }
			)

			// 1. Account Y tries to decrypt Account X record with Account Y's key (passing Tenant-X AAD)
			await expect(
				providerY.decrypt(recordX, { fields: ['confidentialInfo'], aad: 'tenant:account-X' })
			).rejects.toThrow()

			// 2. Account Y tries to decrypt Account X record with Account Y's key (passing Tenant-Y AAD)
			await expect(
				providerY.decrypt(recordX, { fields: ['confidentialInfo'], aad: 'tenant:account-Y' })
			).rejects.toThrow()

			// 3. Even with Account X key, passing Tenant Y's AAD fails AAD cryptographic binding
			const providerXWithWrongAad = new CWebCryptoEncryptionProvider(adekX)
			await expect(
				providerXWithWrongAad.decrypt(recordX, { fields: ['confidentialInfo'], aad: 'tenant:account-Y' })
			).rejects.toThrow()

			// 4. Decrypting with correct Account X key and Tenant X AAD succeeds
			const validRead = await providerX.decrypt(recordX, { fields: ['confidentialInfo'], aad: 'tenant:account-X' })
			expect(validRead.confidentialInfo).toBe('Tenant-X-Confidential')
		})

		it('prevents record and field transposition attacks via deterministic AAD binding', async () => {
			const adek = await CKeyManager.generateAccountDataKey(256, true)
			const provider = new CWebCryptoEncryptionProvider(adek)

			const recordAlice = await provider.encrypt(
				{ id: 'rec-alice-100', ssn: '111-11-1111', role: 'admin' },
				{ fields: ['ssn', 'role'] }
			)
			const recordBob = await provider.encrypt(
				{ id: 'rec-bob-200', ssn: '222-22-2222', role: 'guest' },
				{ fields: ['ssn', 'role'] }
			)

			// Transposition Attack 1: Moving Alice's encrypted ssn into Bob's record
			const transposedBobRecord = {
				...recordBob,
				ssn: recordAlice.ssn
			}

			await expect(
				provider.decrypt(transposedBobRecord, { fields: ['ssn'] })
			).rejects.toThrow()

			// Transposition Attack 2: Moving role ciphertext into ssn field in the same record
			const transposedFieldRecord = {
				...recordAlice,
				ssn: recordAlice.role
			}

			await expect(
				provider.decrypt(transposedFieldRecord, { fields: ['ssn'] })
			).rejects.toThrow()
		})

		it('enforces extractable: false on unwrapped account keys, preventing key leakage via subtle.exportKey', async () => {
			const userPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const accountADEK = await CKeyManager.generateAccountDataKey(256, true)
			const wrappedAdek = await CKeyManager.wrapAccountKeyForUser(accountADEK, userPair.publicKey)

			// Default extractable is false in unwrapAccountKeyForUser
			const unwrappedKey = await CKeyManager.unwrapAccountKeyForUser(wrappedAdek, userPair.privateKey)
			expect(unwrappedKey.extractable).toBe(false)

			const subtle = getSubtleCrypto()

			// subtle.exportKey('raw') must reject
			await expect(
				subtle.exportKey('raw', unwrappedKey)
			).rejects.toThrow()

			// subtle.exportKey('jwk') must reject
			await expect(
				subtle.exportKey('jwk', unwrappedKey)
			).rejects.toThrow()

			// CKeyManager.exportAESKey must reject
			await expect(
				CKeyManager.exportAESKey(unwrappedKey)
			).rejects.toThrow()
		})
	})
})
