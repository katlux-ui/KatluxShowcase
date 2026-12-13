import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { EDataFilterOperator } from '#providers/types'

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

	describe('BUG-055: Client Encrypted Search Post-Pagination Verification', () => {
		const hmacKey = 'flat-client-provider-hmac-key32!'

		it('returns "alice" on Page 1 with pageData.length === 1 and rowCount === 1 for short query "al" at index 25 in 100 rows', async () => {
			const rows: Array<{ id: number; name: string }> = []
			for (let i = 0; i < 100; i++) {
				rows.push({
					id: i,
					name: i === 25 ? 'alice' : `user_${i}`
				})
			}

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: secretKey,
					hmacKey,
					kdfIterations: 1000,
					searchIndex: true,
					fields: ['name'],
					trigramFields: ['name']
				}
			})

			await provider.setData(rows)

			// Page 1 with pageSize 10
			expect(provider.rowCount).toBe(100)
			expect(provider.pageData.length).toBe(10)

			// Search for short query 'al' (2 chars < minSearchLength = 3)
			await provider.setFilter({
				operator: EDataFilterOperator.Contains,
				field: { name: 'al' },
				active: true
			}, true)

			expect(provider.rowCount).toBe(1)
			expect(provider.pageData.length).toBe(1)
			expect((provider.pageData[0] as any).name).toBe('alice')
			expect((provider.pageData[0] as any).id).toBe(25)
		}, 30000)

		it('eliminates trigram false positives and produces full pageSize slices with accurate rowCount', async () => {
			const rows: Array<{ id: number; text: string }> = []
			for (let i = 0; i < 15; i++) {
				rows.push({ id: i, text: `false_positive_abcxyzbcd_${i}` })
			}
			for (let i = 15; i < 30; i++) {
				rows.push({ id: i, text: `true_match_abcd_${i}` })
			}

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: secretKey,
					hmacKey,
					kdfIterations: 1000,
					searchIndex: true,
					fields: ['text'],
					trigramFields: ['text']
				}
			})

			await provider.setData(rows)

			await provider.setFilter({
				operator: EDataFilterOperator.In,
				field: { text: 'abcd' },
				active: true
			}, true)

			// Exactly 15 true matches
			expect(provider.rowCount).toBe(15)
			// Page 1 should contain a full 10-row slice
			expect(provider.pageData.length).toBe(10)
			for (const r of provider.pageData) {
				expect((r as any).text).toContain('abcd')
				expect((r as any).text).not.toContain('abcxyzbcd')
			}

			// Page 2 should contain remaining 5 items
			await provider.setCurrentPage(2)
			expect(provider.pageData.length).toBe(5)
			for (const r of provider.pageData) {
				expect((r as any).text).toContain('abcd')
				expect((r as any).text).not.toContain('abcxyzbcd')
			}
		})
	})
})
