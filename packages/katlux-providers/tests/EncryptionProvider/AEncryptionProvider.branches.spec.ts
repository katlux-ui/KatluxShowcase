import { describe, it, expect } from 'vitest'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'

describe('CNodeCryptoEncryptionProvider & AEncryptionProvider branch coverage', () => {
	it('encrypts/decrypts values, rows, and batches with field selection, aad binding, and strict checks', async () => {
		const provider = new CNodeCryptoEncryptionProvider('test-passphrase-32-chars-long-!!', {
			kid: 'k1'
		})

		// Scalar value encrypt/decrypt + envelope metadata + idempotency + nullish passthrough
		const encVal = await provider.encrypt('hello')
		expect(provider.isEncrypted(encVal)).toBe(true)
		expect(encVal.__encrypted).toBe(true)
		expect(encVal.kid).toBe('k1')
		expect(typeof encVal.ciphertext).toBe('string')
		expect(encVal.ciphertext).not.toContain('hello')
		expect(provider.isEncrypted('plain')).toBe(false)
		expect(await provider.encrypt(encVal)).toBe(encVal)
		expect(await provider.encrypt(null)).toBeNull()
		expect(await provider.encrypt(undefined)).toBeUndefined()
		expect(await provider.decrypt(encVal)).toBe('hello')

		// Row field-level encryption with explicit AAD and record-id AAD binding
		const row = { id: 101, publicName: 'Alice', secret: 'ssn-123-45' }
		const encRow = await provider.encrypt(row, { fields: ['secret'], aad: 'tenant:acme' })
		expect(encRow.id).toBe(101)
		expect(encRow.publicName).toBe('Alice')
		expect(provider.isEncrypted(encRow.secret)).toBe(true)
		expect(encRow.secret.kid).toBe('k1')

		const decRow = await provider.decrypt(encRow, { fields: ['secret'], aad: 'tenant:acme' })
		expect(decRow).toEqual(row)

		// Wrong explicit AAD must fail authentication
		await expect(
			provider.decrypt(encRow, { fields: ['secret'], aad: 'tenant:other' })
		).rejects.toThrow()

		// Swapping encrypted field onto a different record ID must fail record-bound AAD check
		await expect(
			provider.decrypt({ ...encRow, id: 202 }, { fields: ['secret'], aad: 'tenant:acme' })
		).rejects.toThrow()

		// Strict mode rejects unencrypted plaintext in a configured encrypted field
		await expect(
			provider.decrypt(row, { fields: ['secret'], strict: true })
		).rejects.toThrow(/Strict decryption violation: field 'secret'/)

		// Batch array encryption/decryption with field selection and idempotent re-encryption
		const rows = [
			{ id: 1, email: 'a@example.com', role: 'user' },
			{ id: 2, email: 'a@example.com', role: 'admin' }
		]
		const encRows = await provider.encrypt(rows, { fields: ['email'] })
		expect(encRows).toHaveLength(2)
		expect(provider.isEncrypted(encRows[0].email)).toBe(true)
		expect(provider.isEncrypted(encRows[1].email)).toBe(true)
		expect(encRows[0].email.iv).not.toBe(encRows[1].email.iv)
		expect(encRows[0].role).toBe('user')
		expect(await provider.encrypt(encRows, { fields: ['email'] })).toBe(encRows)
		expect(await provider.decrypt(encRows, { fields: ['email'] })).toEqual(rows)
	})
})
