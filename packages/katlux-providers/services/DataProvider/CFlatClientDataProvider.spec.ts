import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from './CFlatClientDataProvider'
import { CWebCryptoEncryptionProvider } from '../EncryptionProvider/CWebCryptoEncryptionProvider'
import { EDataFilterOperator } from '../types'

describe('CFlatClientDataProvider - BUG-042 Client Filtering & Sorting on Encrypted Envelopes', () => {
	const secretKey = 'flat-client-provider-secret-key32!'
	const cryptoProvider = new CWebCryptoEncryptionProvider(secretKey)

	it('emits a development warning and guards against [object Object] comparison when sorting on encrypted fields without shadow buckets', async () => {
		const rawUsers = [
			{ id: 1, name: 'Charlie', secretTag: 'ZZZ' },
			{ id: 2, name: 'Alice', secretTag: 'AAA' },
			{ id: 3, name: 'Bob', secretTag: 'MMM' }
		]

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['secretTag']
			}
		})

		await provider.setData(rawUsers)

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		// Sort by the encrypted field
		provider.setSortList([{ field: 'secretTag', direction: 'asc' }], true)
		await provider.loadPageData()

		// 1. Explicit sort guard must warn developer about missing TASK-031 shadow buckets
		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining(
				'Sorting on encrypted field "secretTag" is not supported without deterministic sortable shadow buckets (TASK-031)'
			)
		)

		// 2. allData rows must remain encrypted at rest
		expect((provider.allData[0] as any).secretTag.__encrypted).toBe(true)

		warnSpy.mockRestore()
	})

	it('emits an informative warning when filtering on an encrypted field without a blind index or decrypted cache, and never matches [object Object]', async () => {
		const rawUsers = [
			{ id: 1, name: 'Alice', email: 'alice@example.com' },
			{ id: 2, name: 'Bob', email: 'bob@example.com' }
		]

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['email']
				// searchIndex: false, decryptedCache: false
			}
		})

		await provider.setData(rawUsers)

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		// 1. Filter by plaintext email
		provider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { email: 'alice@example.com' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining(
				'Filtering on encrypted field "email" without a searchIndex or decryptedCache is not supported'
			)
		)
		expect(provider.filteredData.length).toBe(0)

		// 2. Filtering for "[object Object]" must NEVER match raw ciphertext envelope objects
		provider.setFilter({
			operator: EDataFilterOperator.In,
			field: { email: '[object Object]' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.filteredData.length).toBe(0)

		provider.setFilter({
			operator: EDataFilterOperator.In,
			field: { email: 'object' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.filteredData.length).toBe(0)

		warnSpy.mockRestore()
	})

	it('evaluates local filters (Equal, In, Contains) against in-memory decrypted cache when decryptedCache is enabled', async () => {
		const rawUsers = [
			{ id: 1, name: 'Alice Smith', email: 'alice@example.com', dept: 'Engineering' },
			{ id: 2, name: 'Bob Jones', email: 'bob@example.com', dept: 'Marketing' },
			{ id: 3, name: 'Charlie Day', email: 'charlie@example.com', dept: 'Engineering' }
		]

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['name', 'email'],
				decryptedCache: true
			}
		})

		await provider.setData(rawUsers)

		// 1. In-memory data at rest MUST still hold encrypted ciphertext envelopes
		expect((provider.allData[0] as any).name.__encrypted).toBe(true)
		expect((provider.allData[0] as any).email.__encrypted).toBe(true)

		// 2. Filter on encrypted field 'name' using Equal operator
		provider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Alice Smith' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.filteredData.length).toBe(1)
		expect(provider.pageData.length).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(1)
		expect((provider.pageData[0] as any).name).toBe('Alice Smith')

		// 3. Filter on encrypted field 'email' using substring In operator
		provider.setFilter({
			operator: EDataFilterOperator.In,
			field: { email: 'bob@' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.filteredData.length).toBe(1)
		expect(provider.pageData.length).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(2)
		expect((provider.pageData[0] as any).email).toBe('bob@example.com')

		// 4. Compound AND filter across encrypted field and plaintext field
		provider.setFilter({
			operator: EDataFilterOperator.And,
			field: [
				{ operator: EDataFilterOperator.In, field: { name: 'Smith' }, active: true },
				{ operator: EDataFilterOperator.Equal, field: { dept: 'Engineering' }, active: true }
			],
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.filteredData.length).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(1)
		expect((provider.pageData[0] as any).name).toBe('Alice Smith')
	})

	it('supports pre-encrypted rows with decryptedCache enabled', async () => {
		const rawUsers = [
			{ id: 10, name: 'PreEncrypted Alice', role: 'admin' },
			{ id: 20, name: 'PreEncrypted Bob', role: 'user' }
		]
		const preEncrypted = await cryptoProvider.encrypt(rawUsers, { fields: ['name'] })

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				preEncrypted: true,
				decryptedCache: true,
				fields: ['name']
			}
		})

		await provider.setData(preEncrypted)

		// Filter on encrypted field 'name'
		provider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'PreEncrypted Bob' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.filteredData.length).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(20)
		expect((provider.pageData[0] as any).name).toBe('PreEncrypted Bob')
	})
})
