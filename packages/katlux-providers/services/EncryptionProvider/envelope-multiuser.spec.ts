import { describe, it, expect } from 'vitest'
import { CKeyManager } from './CKeyManager'
import { CRSAEncryptionProvider } from './CRSAEncryptionProvider'
import { CWebCryptoEncryptionProvider } from './CWebCryptoEncryptionProvider'

describe('Multi-User Multi-Tenant Envelope Encryption', () => {
	it('allows User A to insert and User B to view under the same Account using Envelope Encryption', async () => {
		// 1. Setup Users: User A (Admin) and User B (Member), each with their own RSA key pair
		const userAPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		const userBPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		const userCPair = await CRSAEncryptionProvider.generateKeyPair(2048) // Unauthorized User C

		// 2. Setup Account: User A creates an Account and generates the Account Data Encryption Key (ADEK)
		const accountADEK = await CKeyManager.generateAccountDataKey(256)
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
})
