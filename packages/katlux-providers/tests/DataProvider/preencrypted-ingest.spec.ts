import { describe, it, expect } from 'vitest'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CAPIFlatClientDataProvider } from '#providers/DataProvider/CAPIFlatClientDataProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { EDataFilterOperator } from '#providers/types'

describe('Pre-Encrypted Ingest & Search Indexing', () => {
	const encryptionKey = 'pre-enc-master-passphrase-32bytes!'
	const hmacSecret = 'pre-enc-hmac-indexing-key-1234567!'

	it('indexes pre-encrypted rows on CFlatClientDataProvider without leaking plaintext into allData', async () => {
		const cipher = new CWebCryptoEncryptionProvider(encryptionKey, { hmacKey: hmacSecret })

		const rawRows = [
			{ id: 1, name: 'Acme Corporation', tin: '111-222-333' },
			{ id: 2, name: 'Beta Logistics', tin: '444-555-666' },
			{ id: 3, name: 'Gamma Energy', tin: '777-888-999' }
		]

		// Pre-encrypt fields as if returned by a zero-knowledge database
		const encryptedRows = await Promise.all(
			rawRows.map(row => cipher.encrypt(row, { fields: ['name', 'tin'] }))
		)

		// Verify rows are encrypted
		expect((encryptedRows[0].name as any).__encrypted).toBe(true)
		expect((encryptedRows[0].tin as any).__encrypted).toBe(true)

		const provider = new CFlatClientDataProvider({
			pageSize: 10,
			encryption: {
				enabled: true,
				key: encryptionKey,
				hmacKey: hmacSecret,
				preEncrypted: true,
				searchIndex: true,
				fields: ['name', 'tin'],
				trigramFields: ['name']
			}
		})

		await provider.setData(encryptedRows)

		// allData must retain encrypted envelopes (no plaintext persistent storage)
		expect((provider.allData[0].name as any).__encrypted).toBe(true)
		expect((provider.allData[0].tin as any).__encrypted).toBe(true)

		// Substring filter on encrypted 'name'
		provider.setFilter({
			active: true,
			field: { name: 'Acme' },
			operator: EDataFilterOperator.In
		})
		await provider.loadPageData()

		expect(provider.filteredData).toHaveLength(1)
		expect(provider.pageData).toHaveLength(1)
		// Active page slice is decrypted for UI rendering
		expect(provider.pageData[0].name).toBe('Acme Corporation')
		expect(provider.pageData[0].tin).toBe('111-222-333')

		// Filter for Beta
		provider.setFilter({
			active: true,
			field: { name: 'Logistics' },
			operator: EDataFilterOperator.In
		})
		await provider.loadPageData()
		expect(provider.filteredData).toHaveLength(1)
		expect(provider.pageData[0].name).toBe('Beta Logistics')

		// Non-matching filter returns 0 rows
		provider.setFilter({
			active: true,
			field: { name: 'Zeta' },
			operator: EDataFilterOperator.In
		})
		await provider.loadPageData()
		expect(provider.filteredData).toHaveLength(0)
		expect(provider.pageData).toHaveLength(0)
	})

	it('indexes pre-encrypted rows ingested via CAPIFlatClientDataProvider API data reception', async () => {
		const cipher = new CWebCryptoEncryptionProvider(encryptionKey, { hmacKey: hmacSecret })

		const rawRows = [
			{ id: 101, name: 'Alice Walker', email: 'alice@example.com' },
			{ id: 102, name: 'Bob Dylan', email: 'bob@example.com' }
		]

		const encryptedRows = await Promise.all(
			rawRows.map(row => cipher.encrypt(row, { fields: ['name', 'email'] }))
		)

		const apiProvider = new CAPIFlatClientDataProvider({
			apiUrl: '/api/v1/contacts',
			encryption: {
				enabled: true,
				key: encryptionKey,
				hmacKey: hmacSecret,
				preEncrypted: true,
				searchIndex: true,
				fields: ['name', 'email'],
				trigramFields: ['name']
			}
		})

		// Simulate API data packet received by requestProvider
		;(apiProvider.requestProvider as any).invokeDataReceivedCallback({ rows: encryptedRows, rowCount: 2 })

		// Await pending data received indexing pipeline
		if ((apiProvider as any)._lastDataReceivedPromise) {
			await (apiProvider as any)._lastDataReceivedPromise
		}

		expect(apiProvider.allData).toHaveLength(2)
		expect((apiProvider.allData[0].name as any).__encrypted).toBe(true)

		// Filter for Alice via substring trigrams
		apiProvider.setFilter({
			active: true,
			field: { name: 'Alice' },
			operator: EDataFilterOperator.In
		})
		await apiProvider.loadPageData()

		expect(apiProvider.filteredData).toHaveLength(1)
		expect(apiProvider.pageData[0].name).toBe('Alice Walker')
		expect(apiProvider.pageData[0].email).toBe('alice@example.com')
	})

	it('supports exact-match filtering using precomputed blind index columns', async () => {
		const cipher = new CWebCryptoEncryptionProvider(encryptionKey, { hmacKey: hmacSecret })

		const blindIndexTin = await cipher.computeBlindIndex('987-654-321', { field: 'tin' })

		const rawRecord = {
			id: 201,
			name: 'Precomputed Ltd',
			tin: '987-654-321'
		}
		const encryptedRow = await cipher.encrypt(rawRecord, { fields: ['name', 'tin'] })
		const rowWithBidx = {
			...encryptedRow,
			tin_bidx: blindIndexTin,
			tin_bidx_scheme: 'lp1|scope=field-type|locale=default|asciiFold=0|norm=none'
		}

		const provider = new CFlatClientDataProvider({
			encryption: {
				enabled: true,
				key: encryptionKey,
				hmacKey: hmacSecret,
				preEncrypted: true,
				searchIndex: true,
				fields: ['tin'],
				blindIndexFields: ['tin']
			}
		})

		// Manually index the row with precomputed token column
		await provider.searchIndex!.indexRow(rowWithBidx)

		provider.allData = [rowWithBidx]
		provider.setFilter({
			active: true,
			field: { tin: '987-654-321' },
			operator: EDataFilterOperator.Equal
		})
		await provider.loadPageData()

		expect(provider.filteredData).toHaveLength(1)
		expect(provider.pageData[0].tin).toBe('987-654-321')

		// Non-matching exact term
		provider.setFilter({
			active: true,
			field: { tin: '000-000-000' },
			operator: EDataFilterOperator.Equal
		})
		await provider.loadPageData()
		expect(provider.filteredData).toHaveLength(0)
	})
})
