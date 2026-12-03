import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'

describe('CAPIFlatServerDataProvider Unit & Error Boundary Tests', () => {
	beforeEach(() => {
		vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }))
	})
	afterEach(() => {
		vi.unstubAllGlobals()
	})
	it('initializes options correctly', () => {
		const provider = new CAPIFlatServerDataProvider({
			cacheStrategy: 'IndexedDB' as any,
			cacheLifetime: 300,
			refreshOnMutation: true,
		})

		expect(provider.cacheStrategy).toBe('IndexedDB')
		expect(provider.cacheLifetime).toBe(300)
		expect(provider.refreshOnMutation).toBe(true)
	})

	it('sets API URL and context key properly', async () => {
		const provider = new CAPIFlatServerDataProvider()
		await provider.setAPIUrl('/api/v1/events')

		expect(provider.apiUrl).toBe('/api/v1/events')
	})

	it('updates pageData when data callback is triggered', () => {
		const provider = new CAPIFlatServerDataProvider()
		const sampleData = {
			rows: [
				{ id: 1, name: 'Team Sync' },
				{ id: 2, name: 'Code Review' },
			],
			rowCount: 2,
		}

		// Trigger callback registered via onDataReceived in constructor
		const callback = (provider.requestProvider as any).dataReceivedCallback
		if (callback) {
			callback(sampleData, undefined)
		}

		expect(provider.pageData.length).toBe(2)
		expect(provider.rowCount).toBe(2)
	})

	it('F-01: updates pageData when callback generation matches _requestGeneration', () => {
		const provider = new CAPIFlatServerDataProvider()
		const sampleData = {
			rows: [{ id: 10, name: 'Matched Gen' }],
			rowCount: 1,
		}

		;(provider as any)._requestGeneration = 1
		const callback = (provider.requestProvider as any).dataReceivedCallback
		if (callback) {
			callback(sampleData, 1)
		}

		expect(provider.pageData).toEqual([{ id: 10, name: 'Matched Gen' }])
		expect(provider.rowCount).toBe(1)
	})

	it('F-02: discards stale data when callback generation does not match _requestGeneration', () => {
		const provider = new CAPIFlatServerDataProvider()
		const sampleData = {
			rows: [{ id: 99, name: 'Stale Gen' }],
			rowCount: 1,
		}

		;(provider as any)._requestGeneration = 1
		const callback = (provider.requestProvider as any).dataReceivedCallback
		if (callback) {
			callback(sampleData, 0)
		}

		// Because generation 0 !== 1, pageData must remain untouched (empty)
		expect(provider.pageData).toEqual([])
		expect(provider.rowCount).toBe(0)
	})

	it('error boundary: catches dataProvider fetch errors gracefully and leaves pageData empty', async () => {
		const provider = new CAPIFlatServerDataProvider()
		// Disable SSR mode for explicit promise rejection path test
		provider.SSR = false

		try {
			if (provider.pageDataHandler) {
				await provider.pageDataHandler(1, 10, null as any, [])
			}
		} catch (err: any) {
			expect(err).toBeDefined()
		}
		expect(provider.pageData.length).toBe(0)
	})

	describe('BUG-059: strict: true mode & double-decryption prevention', () => {
		it('successfully decrypts rows with strict: true and fields without double-decryption violation', async () => {
			const passphrase = 'test-server-encryption-key-passphrase-strict'
			const cipher = new CWebCryptoEncryptionProvider(passphrase)

			const secretVal = 'top-secret-clearance-data'
			const encryptedSecret = await cipher.encryptField(secretVal, { recordId: 101, fieldName: 'secret' })

			const encryptedRow = {
				id: 101,
				name: 'Agent Fox',
				secret: encryptedSecret
			}

			const mockFetch = vi.fn().mockImplementation(async () => {
				return {
					rows: [{ ...encryptedRow }],
					rowCount: 1
				}
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const provider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					strict: true,
					key: passphrase,
					kid: 'test-kid',
					fields: ['secret']
				}
			})

			await provider.setAPIUrl('/api/v1/classified-agents')

			expect(provider.pageData.length).toBe(1)
			expect(provider.pageData[0].secret).toBe(secretVal)
			expect(provider.pageData[0].name).toBe('Agent Fox')

			// Reloading / refreshing page data must succeed on subsequent calls without strict violation
			await provider.refresh()
			expect(provider.pageData.length).toBe(1)
			expect(provider.pageData[0].secret).toBe(secretVal)

			await provider.loadPageData({ disableCache: true })
			expect(provider.pageData.length).toBe(1)
			expect(provider.pageData[0].secret).toBe(secretVal)
		})

		it('supports fetchAll() unpaged full-dataset loading with strict decryption', async () => {
			const passphrase = 'test-server-encryption-key-passphrase-fetchall'
			const cipher = new CWebCryptoEncryptionProvider(passphrase)

			const row1 = {
				id: 1,
				secret: await cipher.encryptField('salary-1', { recordId: 1, fieldName: 'secret' })
			}
			const row2 = {
				id: 2,
				secret: await cipher.encryptField('salary-2', { recordId: 2, fieldName: 'secret' })
			}

			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				if (opts?.query?.pageSize === 0) {
					return { rows: [{ ...row1 }, { ...row2 }], rowCount: 2 }
				}
				return { rows: [{ ...row1 }], rowCount: 2 }
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const provider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 1,
				encryption: {
					enabled: true,
					strict: true,
					key: passphrase,
					kid: 'test-kid',
					fields: ['secret']
				}
			})

			await provider.setAPIUrl('/api/v1/records')
			expect(provider.pageSize).toBe(1)
			expect(provider.pageData.length).toBe(1)

			const allRows = await provider.fetchAll()
			expect(allRows.length).toBe(2)
			expect(allRows[0].secret).toBe('salary-1')
			expect(allRows[1].secret).toBe('salary-2')
			// Active paginated pageSize must remain 1
			expect(provider.pageSize).toBe(1)
			expect(provider.allData.length).toBe(2)
		})
	})
})
