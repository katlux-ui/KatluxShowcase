import { describe, it, expect } from 'vitest'
import handler from '~/server/api/encryptedDataList.get'
import { DEMO_SERVER_PASSPHRASE as DEMO_ENCRYPTION_KEY } from '~/server/utils/demoCrypto'
import { CWebCryptoEncryptionProvider, decryptPageRows, type IDataResult } from '@katlux/providers'

interface IMockH3Event {
	node: {
		req: { url: string }
		res: { setHeader: (name?: string, val?: string) => void }
	}
}

describe('encryptedDataList.get API endpoint', () => {
	it('generates 100 records and returns encrypted envelopes over the wire', async () => {
		const mockEvent: IMockH3Event = {
			node: {
				req: { url: '/api/encryptedDataList?pageNumber=1&pageSize=10' },
				res: { setHeader: () => {} }
			}
		}

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult
		expect(result).toBeDefined()
		expect(result.rowCount).toBe(100)
		expect(result.rows).toHaveLength(10)

		const firstRow = result.rows[0]
		expect(firstRow.id).toBe(1)
		// Verify name, email, and salary are encrypted envelopes
		expect(firstRow.name.__encrypted).toBe(true)
		expect(typeof firstRow.name.ciphertext).toBe('string')
		expect(firstRow.email.__encrypted).toBe(true)
		expect(typeof firstRow.email.ciphertext).toBe('string')
		expect(firstRow.salary.__encrypted).toBe(true)
		expect(typeof firstRow.salary.ciphertext).toBe('string')

		// Verify unencrypted fields are plain
		expect(typeof firstRow.role).toBe('string')
		expect(typeof firstRow.department).toBe('string')
		expect(typeof firstRow.status).toBe('string')

		// Decrypt using client cipher to verify plaintext integrity
		const clientCipher = new CWebCryptoEncryptionProvider(DEMO_ENCRYPTION_KEY)
		const decName = await clientCipher.decryptField(firstRow.name, { recordId: firstRow.id, fieldName: 'name' })
		expect(typeof decName).toBe('string')
		expect(decName.length).toBeGreaterThan(0)
	})

	it('searches across encrypted names and emails using blind index and trigram filtering', async () => {
		const mockEvent: IMockH3Event = {
			node: {
				req: { url: '/api/encryptedDataList?search=Sophia' },
				res: { setHeader: () => {} }
			}
		}

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult
		expect(result.rowCount).toBeGreaterThan(0)
		expect(result.rowCount).toBeLessThan(100)

		// Decrypt all returned rows to confirm every returned row actually contains 'Sophia'
		const clientCipher = new CWebCryptoEncryptionProvider(DEMO_ENCRYPTION_KEY)
		for (const row of result.rows) {
			const decName = await clientCipher.decryptField(row.name, { recordId: row.id, fieldName: 'name' })
			const decEmail = await clientCipher.decryptField(row.email, { recordId: row.id, fieldName: 'email' })
			const matches = decName.toLowerCase().includes('sophia') || decEmail.toLowerCase().includes('sophia')
			expect(matches).toBe(true)
		}
	})

	it('BUG-055: directSearch with 1-2 char query does not match all 100 rows and returns only verified matches', async () => {
		const mockEvent: IMockH3Event = {
			node: {
				req: { url: '/api/encryptedDataList?search=al' },
				res: { setHeader: () => {} }
			}
		}

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult
		expect(result.rowCount).toBeGreaterThan(0)
		expect(result.rowCount).toBeLessThan(100)

		const clientCipher = new CWebCryptoEncryptionProvider(DEMO_ENCRYPTION_KEY)
		for (const row of result.rows) {
			const decName = await clientCipher.decryptField(row.name, { recordId: row.id, fieldName: 'name' })
			const decEmail = await clientCipher.decryptField(row.email, { recordId: row.id, fieldName: 'email' })
			const matches =
				decName.toLowerCase().includes('al') ||
				decEmail.toLowerCase().includes('al') ||
				(typeof row.role === 'string' && row.role.toLowerCase().includes('al')) ||
				(typeof row.department === 'string' && row.department.toLowerCase().includes('al'))
			expect(matches).toBe(true)
		}
	})

	it('supports structured IDataFilter queries on encrypted fields', async () => {
		const filter = JSON.stringify({
			operator: 'in',
			field: { name: 'Elena' },
			active: true
		})

		const mockEvent: IMockH3Event = {
			node: {
				req: { url: `/api/encryptedDataList?filter=${encodeURIComponent(filter)}` },
				res: { setHeader: () => {} }
			}
		}

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult
		expect(result.rowCount).toBeGreaterThan(0)

		const clientCipher = new CWebCryptoEncryptionProvider(DEMO_ENCRYPTION_KEY)
		for (const row of result.rows) {
			const decName = await clientCipher.decryptField(row.name, { recordId: row.id, fieldName: 'name' })
			expect(decName.toLowerCase()).toContain('elena')
		}
	})

	it('integrates with decryptPageRows to seamlessly decrypt page data', async () => {
		const mockEvent: IMockH3Event = {
			node: {
				req: { url: '/api/encryptedDataList?pageNumber=1&pageSize=5' },
				res: { setHeader: () => {} }
			}
		}

		const apiResponse = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult
		expect(apiResponse.rows).toHaveLength(5)
		expect(apiResponse.rows[0].name.__encrypted).toBe(true)

		const decResult = await decryptPageRows(apiResponse.rows, {
			enabled: true,
			key: DEMO_ENCRYPTION_KEY,
			fields: ['name', 'email', 'salary']
		})

		expect(decResult.decrypted).toBe(true)
		expect(decResult.rows).toHaveLength(5)
		expect(typeof decResult.rows[0].name).toBe('string')
		expect(decResult.rows[0].name.__encrypted).toBeUndefined()
		expect(typeof decResult.rows[0].email).toBe('string')
		expect(typeof decResult.rows[0].salary).toBe('string')
		expect(apiResponse.rowCount).toBe(100)
	})

	it('TASK-124: serves paginated and searched rows from precomputed static fixture without request-time encryption or leaking blind-index tokens', async () => {
		const start = performance.now()
		const pageEvent: IMockH3Event = {
			node: {
				req: { url: '/api/encryptedDataList?pageNumber=2&pageSize=10' },
				res: { setHeader: () => {} }
			}
		}

		const pageResult = (await handler(pageEvent as unknown as Parameters<typeof handler>[0])) as IDataResult
		const elapsedMs = performance.now() - start

		expect(pageResult.rowCount).toBe(100)
		expect(pageResult.rows).toHaveLength(10)
		expect(pageResult.rows[0].id).toBe(11)
		// Paginated lookup requires zero WebCrypto calls and executes well under the 10ms Worker CPU budget
		expect(elapsedMs).toBeLessThan(10)

		// Boundary/Negative check: precomputed *_bidx and *_trigrams metadata must never leak over the wire
		for (const row of pageResult.rows) {
			expect(row.name_bidx).toBeUndefined()
			expect(row.name_trigrams).toBeUndefined()
			expect(row.email_bidx).toBeUndefined()
			expect(row.email_trigrams).toBeUndefined()
		}

		// Negative search check: non-existent query returns 0 rows cleanly
		const emptySearchEvent: IMockH3Event = {
			node: {
				req: { url: '/api/encryptedDataList?search=zzzz_nonexistent_token_999' },
				res: { setHeader: () => {} }
			}
		}
		const emptyResult = (await handler(emptySearchEvent as unknown as Parameters<typeof handler>[0])) as IDataResult
		expect(emptyResult.rowCount).toBe(0)
		expect(emptyResult.rows).toHaveLength(0)
	})
})
