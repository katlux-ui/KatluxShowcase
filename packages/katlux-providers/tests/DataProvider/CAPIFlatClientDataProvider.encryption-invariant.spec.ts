import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'

describe('BUG-035: allData Ciphertext Retention & Double-Decryption Elimination', () => {
	const secretKey = 'bug035-strict-encryption-key-32b!'
	const cryptoProvider = new CWebCryptoEncryptionProvider(secretKey)

	beforeEach(() => {
		vi.restoreAllMocks()
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('ensures allData retains ciphertext envelopes and pageData is decrypted cleanly in strict mode', async () => {
		const rawUsers = [
			{ id: 1, name: 'Alice Smith', email: 'alice@example.com', ssn: '111-22-3333' },
			{ id: 2, name: 'Bob Jones', email: 'bob@example.com', ssn: '444-55-6666' }
		]
		const preEncryptedRows = await cryptoProvider.encrypt(rawUsers, { fields: ['email', 'ssn'] })

		const mockFetch = vi.fn().mockResolvedValue(preEncryptedRows)
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				strict: true,
				fields: ['email', 'ssn']
			}
		})

		await provider.setAPIUrl('/api/v1/users')

		// 1. allData MUST strictly hold only encrypted envelopes for configured fields
		expect(provider.allData.length).toBe(2)
		expect((provider.allData[0] as any).email.__encrypted).toBe(true)
		expect((provider.allData[0] as any).ssn.__encrypted).toBe(true)
		expect((provider.allData[1] as any).email.__encrypted).toBe(true)
		expect((provider.allData[1] as any).ssn.__encrypted).toBe(true)

		// 2. Active pageData is decrypted for display
		expect(provider.pageData.length).toBe(2)
		expect((provider.pageData[0] as any).email).toBe('alice@example.com')
		expect((provider.pageData[0] as any).ssn).toBe('111-22-3333')
		expect((provider.pageData[1] as any).email).toBe('bob@example.com')
		expect((provider.pageData[1] as any).ssn).toBe('444-55-6666')
		expect(provider.error).toBeNull()
	})

	it('eliminates double-decryption crash when loadPageData() is re-invoked on existing pageData in strict mode', async () => {
		const rawUsers = [
			{ id: 1, name: 'Carol Danvers', email: 'carol@example.com' },
			{ id: 2, name: 'David Banner', email: 'david@example.com' }
		]
		const preEncryptedRows = await cryptoProvider.encrypt(rawUsers, { fields: ['email'] })

		const mockFetch = vi.fn().mockResolvedValue(preEncryptedRows)
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				strict: true,
				fields: ['email']
			}
		})

		await provider.setAPIUrl('/api/v1/heroes')

		// First load succeeds
		expect(provider.pageData[0].email).toBe('carol@example.com')

		// Re-trigger loadPageData() repeatedly (simulating re-renders, column sorting, pagination)
		// Prior to fix, this crashed with: "Strict decryption violation: field 'email' contains unencrypted plaintext"
		await provider.loadPageData()
		await provider.loadPageData()

		expect(provider.error).toBeNull()
		expect(provider.pageData[0].email).toBe('carol@example.com')
		expect(provider.pageData[1].email).toBe('david@example.com')
		// allData remains encrypted
		expect((provider.allData[0] as any).email.__encrypted).toBe(true)
		expect((provider.allData[1] as any).email.__encrypted).toBe(true)
	})

	it('encrypts unencrypted fields before placing them into allData when API returns plaintext', async () => {
		const plaintextRows = [
			{ id: 10, name: 'Plain Alice', email: 'plain.alice@example.com' },
			{ id: 20, name: 'Plain Bob', email: 'plain.bob@example.com' }
		]

		const mockFetch = vi.fn().mockResolvedValue(plaintextRows)
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				strict: true,
				fields: ['email']
			}
		})

		await provider.setAPIUrl('/api/v1/plaintext-users')

		// Plaintext incoming fields are encrypted before entering allData
		expect(provider.allData.length).toBe(2)
		expect((provider.allData[0] as any).email.__encrypted).toBe(true)
		expect((provider.allData[1] as any).email.__encrypted).toBe(true)

		// Decrypted pageData contains plaintext
		expect(provider.pageData[0].email).toBe('plain.alice@example.com')
		expect(provider.pageData[1].email).toBe('plain.bob@example.com')
		expect(provider.error).toBeNull()
	})

	it('encrypts new items on create() so that allData strictly retains ciphertext', async () => {
		const initialRows = await cryptoProvider.encrypt(
			[{ id: 1, name: 'Item 1', secretKey: 'SECRET-1' }],
			{ fields: ['secretKey'] }
		)
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			if (opts?.method === 'POST') {
				// Server acknowledges creation with the created item
				return Promise.resolve({ item: { id: 2, name: 'Item 2', secretKey: 'SECRET-2' } })
			}
			return Promise.resolve(initialRows)
		})
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				strict: true,
				fields: ['secretKey']
			}
		})

		await provider.setAPIUrl('/api/v1/items')
		expect(provider.pageData.length).toBe(1)
		expect(provider.pageData[0].secretKey).toBe('SECRET-1')

		// Create new item
		await provider.create({ id: 2, name: 'Item 2', secretKey: 'SECRET-2' })

		// allData has 2 items, BOTH retaining encrypted envelopes for secretKey
		expect(provider.allData.length).toBe(2)
		expect((provider.allData[0] as any).secretKey.__encrypted).toBe(true)
		expect((provider.allData[1] as any).secretKey.__encrypted).toBe(true)

		// pageData renders both decrypted
		expect(provider.pageData.length).toBe(2)
		expect(provider.pageData[0].secretKey).toBe('SECRET-1')
		expect(provider.pageData[1].secretKey).toBe('SECRET-2')
		expect(provider.error).toBeNull()
	})

	it('supports CAPITreeClientDataProvider with strict: true without double-decryption', async () => {
		const treeNodes = [
			{
				id: 1,
				name: 'Department Root',
				budgetTag: 'BUDGET-SECRET',
				children: [
					{ id: 2, name: 'Engineering', budgetTag: 'ENG-SECRET' }
				]
			}
		]
		const encryptedNodes = await cryptoProvider.encrypt(treeNodes, { fields: ['budgetTag'] })

		const mockFetch = vi.fn().mockResolvedValue(encryptedNodes)
		;(globalThis as any).$fetch = mockFetch

		const treeProvider = new CAPITreeClientDataProvider({
			idKey: 'id',
			encryption: {
				enabled: true,
				key: secretKey,
				strict: true,
				fields: ['budgetTag']
			}
		})

		await treeProvider.setAPIUrl('/api/v1/departments')

		// 1. allData retains ciphertext for budgetTag
		expect(treeProvider.allData.length).toBe(1)
		expect((treeProvider.allData[0] as any).budgetTag.__encrypted).toBe(true)

		// 2. pageData renders decrypted
		expect(treeProvider.pageData.length).toBeGreaterThan(0)
		expect((treeProvider.pageData[0] as any).budgetTag).toBe('BUDGET-SECRET')

		// 3. Repeated loadPageData() does not crash in strict mode
		await treeProvider.loadPageData()
		expect(treeProvider.error).toBeNull()
		expect((treeProvider.pageData[0] as any).budgetTag).toBe('BUDGET-SECRET')
	})
})
