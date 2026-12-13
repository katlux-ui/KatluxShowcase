import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CSearchIndex } from '#providers/EncryptionProvider/CSearchIndex'
import { getCipherProvider } from '#providers/DataProvider/encryptionHelpers'
import { buildEncryptedFilterRewriteOptions } from '#providers/DataProvider/outboundFilter'
import { EDataFilterOperator } from '#providers/types'

describe('CFlatClientDataProvider Encryption Suite (DEBT-005)', () => {
	const secretKey = 'flat-client-provider-secret-key32!'
	const cryptoProvider = new CWebCryptoEncryptionProvider(secretKey)

	it('eagerly encrypts designated fields on setData() while keeping unlisted fields in plaintext', async () => {
		const rawUsers = [
			{ id: 1, name: 'Alice Smith', ssn: '000-11-2222', role: 'admin' },
			{ id: 2, name: 'Bob Jones', ssn: '333-44-5555', role: 'user' }
		]

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['name', 'ssn']
			}
		})

		await provider.setData(rawUsers)

		// 1. allData in memory MUST hold ciphertext for name and ssn
		expect(provider.allData.length).toBe(2)
		expect((provider.allData[0] as any).id).toBe(1)
		expect((provider.allData[0] as any).role).toBe('admin')
		expect((provider.allData[0] as any).name.__encrypted).toBe(true)
		expect((provider.allData[0] as any).ssn.__encrypted).toBe(true)
		expect((provider.allData[1] as any).id).toBe(2)
		expect((provider.allData[1] as any).role).toBe('user')
		expect((provider.allData[1] as any).name.__encrypted).toBe(true)
		expect((provider.allData[1] as any).ssn.__encrypted).toBe(true)

		// 2. pageData MUST be decrypted
		expect(provider.pageData.length).toBe(2)
		expect((provider.pageData[0] as any).name).toBe('Alice Smith')
		expect((provider.pageData[0] as any).ssn).toBe('000-11-2222')
		expect((provider.pageData[1] as any).name).toBe('Bob Jones')
		expect((provider.pageData[1] as any).ssn).toBe('333-44-5555')
	})

	it('preserves pre-encrypted envelopes on setData() without double-encrypting (idempotency)', async () => {
		const rawUsers = [
			{ id: 1, name: 'PreEncrypted Alice', role: 'admin' }
		]
		// Pre-encrypt row with CWebCryptoEncryptionProvider (e.g. from Web Worker or IndexedDB)
		const preEncrypted = await cryptoProvider.encrypt(rawUsers, { fields: ['name'] })
		const initialCiphertext = preEncrypted[0].name.ciphertext

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 5,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['name']
			}
		})

		await provider.setData(preEncrypted)

		// Ciphertext should not be double-encrypted
		expect((provider.allData[0] as any).name.ciphertext).toBe(initialCiphertext)
		// Active page slice should decrypt correctly
		expect((provider.pageData[0] as any).name).toBe('PreEncrypted Alice')
	})

	it('retains ciphertext in allData across pagination while lazily decrypting only active pageData', async () => {
		const records = Array.from({ length: 6 }, (_, i) => ({
			id: i + 1,
			secretInfo: `Secret payload #${i + 1}`,
			category: 'general'
		}))

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 2, // 3 pages of 2 items each
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['secretInfo']
			}
		})

		await provider.setData(records)

		expect(provider.rowCount).toBe(6)
		expect(provider.allData.length).toBe(6)

		// All 6 items in allData must be ciphertext
		for (let i = 0; i < 6; i++) {
			expect((provider.allData[i] as any).secretInfo.__encrypted).toBe(true)
		}

		// Page 1: only rows 0 and 1 are plaintext
		expect(provider.pageData.length).toBe(2)
		expect((provider.pageData[0] as any).id).toBe(1)
		expect((provider.pageData[0] as any).secretInfo).toBe('Secret payload #1')
		expect((provider.pageData[1] as any).id).toBe(2)
		expect((provider.pageData[1] as any).secretInfo).toBe('Secret payload #2')

		// Navigate to Page 2
		provider.setCurrentPage(2)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(2)
		expect((provider.pageData[0] as any).id).toBe(3)
		expect((provider.pageData[0] as any).secretInfo).toBe('Secret payload #3')
		expect((provider.pageData[1] as any).id).toBe(4)
		expect((provider.pageData[1] as any).secretInfo).toBe('Secret payload #4')

		// allData rows still retain ciphertext!
		expect((provider.allData[2] as any).secretInfo.__encrypted).toBe(true)
		expect((provider.allData[3] as any).secretInfo.__encrypted).toBe(true)
	})

	it('supports runtime key rotation via setEncryption()', async () => {
		const oldKey = 'old-flat-key-32-characters-v1!!'
		const newKey = 'new-flat-key-32-characters-v2!!'

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 5,
			encryption: {
				enabled: true,
				key: oldKey,
				fields: ['note']
			}
		})

		await provider.setData([{ id: 1, note: 'Initial Note' }])
		expect((provider.pageData[0] as any).note).toBe('Initial Note')

		// Rotate key
		provider.setEncryption({
			enabled: true,
			key: newKey,
			fields: ['note']
		})

		await provider.setData([{ id: 2, note: 'Rotated Note' }])
		expect((provider.pageData[0] as any).note).toBe('Rotated Note')

		// Decrypt directly with new key to verify it used the rotated key
		const newCrypto = new CWebCryptoEncryptionProvider(newKey)
		const decrypted = await newCrypto.decrypt(provider.allData[0], { fields: ['note'] })
		expect(decrypted.note).toBe('Rotated Note')
	})

	it('supports clearEncryption() to remove encryption and wipe cached cipher', async () => {
		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 5,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['note']
			}
		})

		await provider.setData([{ id: 1, note: 'Encrypted Note' }])
		expect((provider.allData[0] as any).note.__encrypted).toBe(true)

		provider.clearEncryption()
		expect(provider.isEncryptionEnabled).toBe(false)
		expect(provider.encryption).toBeUndefined()

		// Setting data after clearEncryption stores plaintext directly
		provider.setData([{ id: 2, note: 'Plaintext Note' }])
		expect((provider.allData[0] as any).note).toBe('Plaintext Note')
	})

	it('supports chunked ingestion via setDataChunked() with progress tracking and yielding', async () => {
		const items = Array.from({ length: 25 }, (_, i) => ({
			id: i + 1,
			content: `Item number ${i + 1}`
		}))

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['content']
			}
		})

		const progressReports: number[] = []
		await provider.setDataChunked(items, {
			chunkSize: 10,
			onProgress: (p) => {
				progressReports.push(p.percent)
			},
			yieldStrategy: 'microtask'
		})

		expect(provider.rowCount).toBe(25)
		expect(provider.allData.length).toBe(25)
		expect((provider.allData[0] as any).content.__encrypted).toBe(true)
		expect((provider.pageData[0] as any).content).toBe('Item number 1')
		expect(progressReports).toContain(100)
		expect(progressReports.length).toBeGreaterThanOrEqual(3)
	})

	it('supports blind indexing and trigram filtering on encrypted fields via CSearchIndex', async () => {
		const data = [
			{ id: 1, name: 'Grace Hopper', department: 'Engineering' },
			{ id: 2, name: 'Ada Lovelace', department: 'Mathematics' },
			{ id: 3, name: 'Margaret Hamilton', department: 'Software' }
		]

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				hmacKey: 'dedicated-test-hmac-key',
				fields: ['name'],
				blindIndexFields: ['name'],
				trigramFields: ['name'],
				searchIndex: true
			}
		})

		await provider.setData(data)

		// 1. Exact match filter on encrypted field
		provider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Ada Lovelace' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.rowCount).toBe(1)
		expect((provider.pageData[0] as any).name).toBe('Ada Lovelace')

		// 2. Substring trigram search (contains) on encrypted field
		provider.setFilter({
			operator: EDataFilterOperator.In,
			field: { name: 'Hopp' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.rowCount).toBe(1)
		expect((provider.pageData[0] as any).name).toBe('Grace Hopper')

		// 3. Clear filter
		provider.setFilter(null, true)
		await provider.loadPageData()
		expect(provider.rowCount).toBe(3)
	})

	it('supports distinct dedicated hmacKey for search indexing (MINOR-5)', async () => {
		const data = [
			{ id: 1, name: 'Grace Hopper', department: 'Engineering' },
			{ id: 2, name: 'Ada Lovelace', department: 'Mathematics' }
		]

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				hmacKey: 'dedicated-hmac-key-different-from-enc-secret!',
				fields: ['name'],
				blindIndexFields: ['name'],
				searchIndex: true
			}
		})

		await provider.setData(data)

		provider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Ada Lovelace' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.rowCount).toBe(1)
		expect((provider.pageData[0] as any).name).toBe('Ada Lovelace')
	})

	it('operates synchronously and with zero overhead when encryption is not configured', () => {
		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 5
		})

		const data = [{ id: 1, name: 'Zero Cost' }]
		// Synchronous invocation without await
		const ret = provider.setData(data)
		expect(ret).toBeUndefined()
		expect(provider.rowCount).toBe(1)
		expect(provider.pageData[0].name).toBe('Zero Cost')
	})

	it('validates 100-row dataset where allData rests encrypted and only visible page slice is decrypted', async () => {
		const dataset = Array.from({ length: 100 }, (_, i) => ({
			id: i + 1,
			name: `Employee ${i + 1}`,
			role: 'Engineer',
			salary: `$${80000 + i * 1000}`,
			secretCode: `SEC-${1000 + i}`
		}))

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['salary', 'secretCode']
			}
		})

		await provider.setData(dataset)

		// 1. Total dataset count is 100
		expect(provider.rowCount).toBe(100)
		expect(provider.allData.length).toBe(100)

		// 2. ALL 100 rows in allData MUST be encrypted in memory
		for (let i = 0; i < 100; i++) {
			const row = provider.allData[i] as any
			expect(row.salary.__encrypted).toBe(true)
			expect(row.secretCode.__encrypted).toBe(true)
			expect(typeof row.salary.ciphertext).toBe('string')
			expect(typeof row.secretCode.ciphertext).toBe('string')
		}

		// 3. ONLY visible pageData (10 rows) is decrypted
		expect(provider.pageData.length).toBe(10)
		for (let i = 0; i < 10; i++) {
			const row = provider.pageData[i] as any
			expect(row.id).toBe(i + 1)
			expect(row.salary).toBe(`$${80000 + i * 1000}`)
			expect(row.secretCode).toBe(`SEC-${1000 + i}`)
			expect(row.salary.__encrypted).toBeUndefined()
		}

		// 4. Navigate to Page 2
		provider.setCurrentPage(2)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(10)
		// Page 2 rows (indices 10..19, id 11..20) are decrypted
		for (let i = 0; i < 10; i++) {
			const row = provider.pageData[i] as any
			expect(row.id).toBe(11 + i)
			expect(row.salary).toBe(`$${80000 + (10 + i) * 1000}`)
			expect(row.secretCode).toBe(`SEC-${1000 + (10 + i)}`)
		}

		// 5. Inactive rows in allData (e.g. page 1 and page 3) STILL rest encrypted in memory
		expect((provider.allData[0] as any).salary.__encrypted).toBe(true)
		expect((provider.allData[50] as any).salary.__encrypted).toBe(true)
		expect((provider.allData[99] as any).salary.__encrypted).toBe(true)
	})

	it('evaluates hybrid compound filters across encrypted and unindexed plaintext fields (BUG-031)', async () => {
		const rawUsers = [
			{ id: 1, email: 'alice@example.com', status: 'Active' },
			{ id: 2, email: 'alice@example.com', status: 'Suspended' },
			{ id: 3, email: 'bob@example.com', status: 'Active' },
			{ id: 4, email: 'bob@example.com', status: 'Inactive' }
		]

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				hmacKey: 'dedicated-bidx-hmac-key32bytes!',
				searchIndex: true,
				fields: ['email'], // ONLY email is encrypted and blind-indexed; status is plaintext
				blindIndexFields: ['email']
			}
		})

		await provider.setData(rawUsers)

		// 1. Filter with mixed blind-indexed and unindexed shorthand compound filter
		provider.setFilter({
			and: [
				{ email: 'alice@example.com' },
				{ status: 'Active' }
			]
		} as any, true)

		await provider.loadPageData()

		expect(provider.filteredData.length).toBe(1)
		expect(provider.pageData.length).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(1)
		expect((provider.pageData[0] as any).email).toBe('alice@example.com')
		expect((provider.pageData[0] as any).status).toBe('Active')

		// 2. Filter matching the other email with Active status
		provider.setFilter({
			operator: EDataFilterOperator.And,
			field: [
				{ operator: EDataFilterOperator.Equal, field: { email: 'bob@example.com' }, active: true },
				{ operator: EDataFilterOperator.Equal, field: { status: 'Inactive' }, active: true }
			],
			active: true
		}, true)

		await provider.loadPageData()

		expect(provider.filteredData.length).toBe(1)
		expect(provider.pageData.length).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(4)
		expect((provider.pageData[0] as any).email).toBe('bob@example.com')
		expect((provider.pageData[0] as any).status).toBe('Inactive')
	})

	it('eliminates non-contiguous trigram false positives and handles short queries in CFlatClientDataProvider (BUG-032)', async () => {
		const dataset = [
			{ id: 1, name: 'Alice Smith', notes: 'abcxyzbcd' }, // False positive candidate for 'abcd'
			{ id: 2, name: 'Bob Jones', notes: 'document_abcd_verified' }, // True positive match for 'abcd'
			{ id: 3, name: 'Charlie Day', notes: 'plain note' }
		]

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				hmacKey: 'dedicated-bidx-hmac-key32bytes!',
				searchIndex: true,
				fields: ['name', 'notes'],
				blindIndexFields: ['name', 'notes'],
				trigramFields: ['name', 'notes']
			}
		})

		await provider.setData(dataset)

		// 1. Query 'abcd' across encrypted 'notes' field
		provider.setFilter({
			operator: EDataFilterOperator.In,
			field: { notes: 'abcd' },
			active: true
		}, true)
		await provider.loadPageData()

		// Secondary plaintext verification MUST filter out "abcxyzbcd" and keep only "document_abcd_verified"
		expect(provider.pageData.length).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(2)
		expect((provider.pageData[0] as any).notes).toBe('document_abcd_verified')

		// 2. Short query 'al' (length 2 < 3) across encrypted 'name' field
		provider.setFilter({
			operator: EDataFilterOperator.In,
			field: { name: 'al' },
			active: true
		}, true)
		await provider.loadPageData()

		// Short query fallback MUST return Alice without false negatives
		expect(provider.pageData.length).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(1)
		expect((provider.pageData[0] as any).name).toBe('Alice Smith')
	})

	describe('BUG-058 Invariants and Encrypted Sorting', () => {
		it('handles repeated loadPageData() calls with pageSize: 0 and encryption.strict: true without strict decryption violation', async () => {
			const users = [
				{ id: 1, name: 'Alice Smith', ssn: '000-11-2222' },
				{ id: 2, name: 'Bob Jones', ssn: '333-44-5555' }
			]

			// Test with decryptedCache: false
			const providerUncached = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 0,
				encryption: {
					enabled: true,
					strict: true,
					key: secretKey,
					fields: ['name', 'ssn'],
					decryptedCache: false
				}
			})

			await providerUncached.setData(users)
			expect(providerUncached.pageData.length).toBe(2)
			expect((providerUncached.pageData[0] as any).name).toBe('Alice Smith')
			// _rowMap must retain ciphertext envelopes
			expect((providerUncached.rowMap[0] as any).name.__encrypted).toBe(true)

			// Subsequent calls to loadPageData() must not throw strict decryption violations
			await expect(providerUncached.loadPageData()).resolves.not.toThrow()
			await expect(providerUncached.loadPageData()).resolves.not.toThrow()
			expect(providerUncached.pageData.length).toBe(2)
			expect((providerUncached.pageData[0] as any).name).toBe('Alice Smith')
			expect((providerUncached.rowMap[0] as any).name.__encrypted).toBe(true)

			// Test with decryptedCache: true
			const providerCached = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 0,
				encryption: {
					enabled: true,
					strict: true,
					key: secretKey,
					fields: ['name', 'ssn'],
					decryptedCache: true
				}
			})

			await providerCached.setData(users)
			expect(providerCached.pageData.length).toBe(2)
			expect((providerCached.pageData[0] as any).name).toBe('Alice Smith')
			expect((providerCached.rowMap[0] as any).name.__encrypted).toBe(true)

			await expect(providerCached.loadPageData()).resolves.not.toThrow()
			await expect(providerCached.loadPageData()).resolves.not.toThrow()
			expect(providerCached.pageData.length).toBe(2)
			expect((providerCached.pageData[0] as any).name).toBe('Alice Smith')
			expect((providerCached.rowMap[0] as any).name.__encrypted).toBe(true)
		})

		it('memoizes page decryption verifying cipherProvider.decrypt is not re-invoked when navigating back to an already-decrypted page with decryptedCache: true', async () => {
			const dataset = [
				{ id: 1, info: 'Alpha Item' },
				{ id: 2, info: 'Beta Item' },
				{ id: 3, info: 'Gamma Item' },
				{ id: 4, info: 'Delta Item' }
			]

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 2,
				encryption: {
					enabled: true,
					key: secretKey,
					fields: ['info'],
					decryptedCache: true
				}
			})

			await provider.setData(dataset)
			// Clear cache to simulate lazy page decryption from ciphertext at rest
			provider.clearDecryptedCache()

			const cipher = getCipherProvider(provider.encryption!)!
			expect(cipher).toBeDefined()
			const decryptSpy = vi.spyOn(cipher, 'decrypt')

			// 1. Initial Page 1 load decrypts and memoizes Page 1 (items 1 & 2)
			await provider.loadPageData()
			expect(provider.pageData.length).toBe(2)
			expect((provider.pageData[0] as any).info).toBe('Alpha Item')
			expect(decryptSpy).toHaveBeenCalledTimes(1)

			decryptSpy.mockClear()

			// 2. Navigate to Page 2: decrypts and memoizes Page 2 (items 3 & 4)
			provider.setCurrentPage(2)
			await provider.loadPageData()
			expect(provider.pageData.length).toBe(2)
			expect((provider.pageData[0] as any).info).toBe('Gamma Item')
			expect(decryptSpy).toHaveBeenCalledTimes(1)

			decryptSpy.mockClear()

			// 3. Navigate back to Page 1: all items (1 & 2) are already cached in decryptedCache
			provider.setCurrentPage(1)
			await provider.loadPageData()
			expect(provider.pageData.length).toBe(2)
			expect((provider.pageData[0] as any).info).toBe('Alpha Item')
			expect((provider.pageData[1] as any).info).toBe('Beta Item')

			// cipherProvider.decrypt must NOT be invoked again
			expect(decryptSpy).not.toHaveBeenCalled()

			decryptSpy.mockRestore()
		})

		it('sorts rows on encrypted field when decryptedCache: true is enabled in CFlatClientDataProvider', async () => {
			const users = [
				{ id: 1, name: 'Zack Morris', role: 'Student' },
				{ id: 2, name: 'Alice Smith', role: 'Teacher' },
				{ id: 3, name: 'Bob Jones', role: 'Counselor' }
			]

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: secretKey,
					fields: ['name'],
					decryptedCache: true
				}
			})

			const warnSpy = vi.spyOn(console, 'warn')

			await provider.setData(users)
			expect(provider.rowCount).toBe(3)

			// Sort ascending on encrypted field 'name'
			await provider.setSortList([{ field: 'name', direction: 'asc' }], true)

			expect(provider.pageData.map((r: any) => r.name)).toEqual(['Alice Smith', 'Bob Jones', 'Zack Morris'])
			// Memory at rest stays encrypted
			expect((provider.allData[0] as any).name.__encrypted).toBe(true)
			expect((provider.rowMap[0] as any).name.__encrypted).toBe(true)

			// Sort descending on encrypted field 'name'
			await provider.setSortList([{ field: 'name', direction: 'desc' }], true)

			expect(provider.pageData.map((r: any) => r.name)).toEqual(['Zack Morris', 'Bob Jones', 'Alice Smith'])

			// Verify no warning about direct sorting without shadow buckets was logged
			const directSortWarnings = warnSpy.mock.calls.filter(call =>
				String(call[0]).includes('Direct sorting on encrypted column')
			)
			expect(directSortWarnings.length).toBe(0)

			warnSpy.mockRestore()
		})
	})

	it('TASK-082: forwards encryption.kdfIterations into AEncryptedClientProvider._initSearchIndex() and outboundFilter', async () => {
		const hmacSecret = 'task-082-provider-hmac-secret-32b!'
		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				hmacKey: hmacSecret,
				fields: ['name'],
				blindIndexFields: ['name'],
				searchIndex: true,
				kdfIterations: 100_000
			}
		})

		expect(provider.searchIndex).toBeDefined()
		expect(provider.searchIndex!.options.kdfIterations).toBe(100_000)

		await provider.setData([
			{ id: 1, name: 'Grace Hopper' },
			{ id: 2, name: 'Ada Lovelace' }
		])

		// Provider searchIndex token must match standalone CSearchIndex configured with kdfIterations: 100_000
		const matchingIndex = new CSearchIndex(hmacSecret, ['name'], { kdfIterations: 100_000 })
		const defaultIndex = new CSearchIndex(hmacSecret, ['name'])

		const providerToken = await provider.searchIndex!.computeToken('Ada Lovelace', 'name')
		expect(providerToken).toBe(await matchingIndex.computeToken('Ada Lovelace', 'name'))
		expect(providerToken).not.toBe(await defaultIndex.computeToken('Ada Lovelace', 'name'))

		// Outbound filter rewrite helper also derives HMAC key with kdfIterations: 100_000
		const rewriteOpts = await buildEncryptedFilterRewriteOptions({
			enabled: true,
			key: secretKey,
			hmacKey: hmacSecret,
			fields: ['name'],
			blindIndexFields: ['name'],
			searchIndex: true,
			kdfIterations: 100_000
		})
		expect(rewriteOpts?.blindIndexFields?.name).toBeDefined()

		// Filtering works cleanly end-to-end
		provider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Ada Lovelace' },
			active: true
		}, true)
		await provider.loadPageData()
		expect(provider.rowCount).toBe(1)
		expect((provider.pageData[0] as any).name).toBe('Ada Lovelace')
	})
})
