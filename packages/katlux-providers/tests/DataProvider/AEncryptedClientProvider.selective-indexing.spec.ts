import { describe, it, expect, vi, afterEach } from 'vitest'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'
import { CSearchIndex } from '#providers/EncryptionProvider/CSearchIndex'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { EDataFilterOperator } from '#providers/types'

describe('AEncryptedClientProvider', () => {
	const AES_KEY = 'client-selective-aes-key-32bytes!'
	const HMAC_KEY = 'client-selective-hmac-key-32bytes!'

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('leaves all encrypted fields as pure randomized AEAD ciphertext with zero search tokens when hmacKey is configured without explicit indexed fields', async () => {
		const deriveSpy = vi.spyOn(CKeyManager, 'deriveBlindIndexHmacKey')
		const bidxSpy = vi.spyOn(CKeyManager, 'computeBlindIndex')

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: AES_KEY,
				hmacKey: HMAC_KEY,
				kdfIterations: 1000,
				fields: ['email', 'ssn', 'salary']
			}
		})

		expect(provider.searchIndex).toBeUndefined()

		await provider.setData([
			{ id: 1, email: 'alice@example.com', ssn: '123-45-6789', salary: 140000 },
			{ id: 2, email: 'alice@example.com', ssn: '123-45-6789', salary: 140000 }
		])

		expect(deriveSpy).not.toHaveBeenCalled()
		expect(bidxSpy).not.toHaveBeenCalled()

		// Identical plaintexts produce distinct randomized AEAD ciphertexts with zero companion token columns
		const row0 = provider.allData[0] as Record<string, any>
		const row1 = provider.allData[1] as Record<string, any>
		expect(row0.email.__encrypted).toBe(true)
		expect(row0.ssn.__encrypted).toBe(true)
		expect(row0.salary.__encrypted).toBe(true)
		expect(row0.email.ciphertext).not.toBe(row1.email.ciphertext)
		expect(row0.ssn.ciphertext).not.toBe(row1.ssn.ciphertext)
		expect(row0.email_bidx).toBeUndefined()
		expect(row0.ssn_bidx).toBeUndefined()
		expect(row0.ssn_trigrams).toBeUndefined()
		expect(row0.salary_bidx).toBeUndefined()
	})

	it('generates blind-index and trigram tokens exclusively for explicitly opted-in fields in CFlatClientDataProvider', async () => {
		const bidxSpy = vi.spyOn(CKeyManager, 'computeBlindIndex')

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: AES_KEY,
				hmacKey: HMAC_KEY,
				kdfIterations: 1000,
				fields: ['email', 'name', 'ssn', 'salary'],
				blindIndexFields: ['email'],
				trigramFields: ['name']
			}
		})

		expect(provider.searchIndex).toBeDefined()
		expect(provider.searchIndex!.isFieldIndexed('email')).toBe(true)
		expect(provider.searchIndex!.isFieldBlindIndexed('email')).toBe(true)
		expect(provider.searchIndex!.isFieldTrigramIndexed('email')).toBe(false)

		expect(provider.searchIndex!.isFieldIndexed('name')).toBe(true)
		expect(provider.searchIndex!.isFieldBlindIndexed('name')).toBe(false)
		expect(provider.searchIndex!.isFieldTrigramIndexed('name')).toBe(true)

		expect(provider.searchIndex!.isFieldIndexed('ssn')).toBe(false)
		expect(provider.searchIndex!.isFieldIndexed('salary')).toBe(false)

		await provider.setData([
			{ id: 1, email: 'alice@example.com', name: 'Alice Hopper', ssn: '111-22-3333', salary: 120000 },
			{ id: 2, email: 'bob@example.com', name: 'Bob Lovelace', ssn: '444-55-6666', salary: 150000 }
		])

		// Verify computeBlindIndex was ONLY invoked for email (eq) and name (tri), NEVER for ssn or salary
		const indexedCallFields = bidxSpy.mock.calls.map(call => (call[2] as { field?: string } | undefined)?.field)
		const indexedCallTypes = bidxSpy.mock.calls.map(call => ({
			field: (call[2] as { field?: string } | undefined)?.field,
			type: (call[2] as { type?: string } | undefined)?.type
		}))
		expect(indexedCallFields).not.toContain('ssn')
		expect(indexedCallFields).not.toContain('salary')
		expect(indexedCallTypes.some(c => c.field === 'email' && c.type === 'eq')).toBe(true)
		expect(indexedCallTypes.some(c => c.field === 'email' && c.type === 'tri')).toBe(false)
		expect(indexedCallTypes.some(c => c.field === 'name' && c.type === 'tri')).toBe(true)
		expect(indexedCallTypes.some(c => c.field === 'name' && c.type === 'eq')).toBe(false)

		// Verify per-row index entries: unindexed fields have ZERO search entries
		const encRow0 = provider.allData[0] as Record<string, any>
		const emailEntry = provider.searchIndex!.getEntry(encRow0, 'email')
		const nameEntry = provider.searchIndex!.getEntry(encRow0, 'name')
		expect(emailEntry?.token).toMatch(/^[a-f0-9]{64}$/)
		expect(emailEntry?.trigrams.size).toBe(0)
		expect(nameEntry?.token).toBe('')
		expect(nameEntry?.trigrams.size).toBeGreaterThan(0)
		expect(provider.searchIndex!.getEntry(encRow0, 'ssn')).toBeUndefined()
		expect(provider.searchIndex!.getEntry(encRow0, 'salary')).toBeUndefined()

		// Unindexed encrypted fields remain pure randomized AEAD ciphertext in allData
		expect(encRow0.ssn.__encrypted).toBe(true)
		expect(encRow0.salary.__encrypted).toBe(true)

		// Equality query on opted-in blind-index field works
		await provider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { email: 'alice@example.com' },
			active: true
		}, true)
		expect(provider.rowCount).toBe(1)
		expect((provider.pageData[0] as any).email).toBe('alice@example.com')

		// Substring query on opted-in trigram field works
		await provider.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'Lovelace' },
			active: true
		}, true)
		expect(provider.rowCount).toBe(1)
		expect((provider.pageData[0] as any).name).toBe('Bob Lovelace')
	})

	it('generates only range buckets (zero HMAC tokens) when hmacKey is configured alongside rangeBuckets without blindIndexFields or trigramFields', async () => {
		const deriveSpy = vi.spyOn(CKeyManager, 'deriveBlindIndexHmacKey')
		const bidxSpy = vi.spyOn(CKeyManager, 'computeBlindIndex')

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: AES_KEY,
				hmacKey: HMAC_KEY,
				kdfIterations: 1000,
				fields: ['orderTotal', 'ssn'],
				rangeBuckets: {
					orderTotal: { type: 'stepped', step: 25000, min: 0, max: 150000, sensitivity: 'standard' }
				}
			}
		})

		await provider.setData([
			{ id: 1, orderTotal: 30000, ssn: '111-11-1111' },
			{ id: 2, orderTotal: 90000, ssn: '222-22-2222' }
		])

		expect(deriveSpy).not.toHaveBeenCalled()
		expect(bidxSpy).not.toHaveBeenCalled()
		expect(provider.searchIndex!.isFieldIndexed('orderTotal')).toBe(true)
		expect(provider.searchIndex!.isFieldIndexed('ssn')).toBe(false)
		expect(provider.searchIndex!.getEntry(provider.allData[0], 'ssn')).toBeUndefined()
		expect(provider.searchIndex!.getEntry(provider.allData[0], 'orderTotal')).toEqual({
			token: '',
			trigrams: new Set(),
			bucket: '25000-49999'
		})

		await provider.setFilter({
			operator: EDataFilterOperator.GreaterThanOrEqual,
			field: { orderTotal: 75000 },
			active: true
		}, true)
		expect(provider.rowCount).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(2)
	})

	it('enforces selective field indexing on CTreeClientDataProvider and standalone CSearchIndex', async () => {
		const treeProvider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false,
			encryption: {
				enabled: true,
				key: AES_KEY,
				hmacKey: HMAC_KEY,
				kdfIterations: 1000,
				fields: ['label', 'secretCode'],
				trigramFields: ['label']
			}
		})

		await treeProvider.setData([
			{ id: 1, parentId: null, label: 'Security Root', secretCode: 'TOP-1' },
			{ id: 2, parentId: 1, label: 'Cipher Ops', secretCode: 'TOP-2' }
		])

		expect(treeProvider.searchIndex!.isFieldIndexed('label')).toBe(true)
		expect(treeProvider.searchIndex!.isFieldIndexed('secretCode')).toBe(false)
		expect(treeProvider.searchIndex!.getEntry(treeProvider.allData[0], 'secretCode')).toBeUndefined()

		await treeProvider.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { label: 'Cipher' },
			active: true
		}, true)
		expect(treeProvider.pageData.map((n: any) => n.id)).toEqual([1, 2])

		// Standalone CSearchIndex with explicit blindIndexFields / trigramFields
		const index = new CSearchIndex(HMAC_KEY, [], {
			kdfIterations: 1000,
			blindIndexFields: ['email'],
			trigramFields: ['bio']
		})
		const row = { id: 10, email: 'carol@example.com', bio: 'Cryptographer', ssn: '999-99-9999' }
		await index.indexRow(row)

		expect(index.getEntry(row, 'email')?.token).toMatch(/^[a-f0-9]{64}$/)
		expect(index.getEntry(row, 'email')?.trigrams.size).toBe(0)
		expect(index.getEntry(row, 'bio')?.token).toBe('')
		expect(index.getEntry(row, 'bio')?.trigrams.size).toBeGreaterThan(0)
		expect(index.getEntry(row, 'ssn')).toBeUndefined()
	})
})
