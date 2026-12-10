import { describe, it, expect } from 'vitest'
import handler from '~/server/api/encryptedDataList.get'
import {
	DEMO_HMAC_KEY,
	DEMO_SERVER_PASSPHRASE as DEMO_ENCRYPTION_KEY,
	DEMO_SESSION_TOKEN
} from '~/server/utils/demoCrypto'
import * as fixture from '~/server/utils/encryptedDatatableFixture'
import {
	CKeyManager,
	CWebCryptoEncryptionProvider,
	EDataFilterOperator,
	decryptPageRows,
	rewriteEncryptedFilters,
	type IDataFilter,
	type IDataResult,
	type IEncryptedPayload
} from '@katlux/providers'

type IEncryptedTestRow = {
	id: number
	name: IEncryptedPayload
	email: IEncryptedPayload
	salary: IEncryptedPayload
	role: string
	department: string
	status: string
}

async function rewriteClientFilter(filter: IDataFilter): Promise<IDataFilter> {
	const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(DEMO_HMAC_KEY, {
		kdfIterations: 100_000
	})
	const keyring = { activeKid: 'default', keys: { default: { key: hmacKey, status: 'active' as const } } }
	const rewritten = await rewriteEncryptedFilters(filter, {
		blindIndexFields: {
			name: { keyring, column: 'name_bidx' },
			email: { keyring, column: 'email_bidx' }
		},
		trigramFields: {
			name: { keyring, column: 'name_trigrams' },
			email: { keyring, column: 'email_trigrams' }
		}
	})
	return rewritten.filters as IDataFilter
}

interface IMockH3Event {
	node: {
		req: { url: string; headers?: Record<string, string> }
		res: { setHeader: (name?: string, val?: string) => void }
	}
}

const AUTH_HEADERS = { 'x-demo-session': DEMO_SESSION_TOKEN }

type TGlobalWithWarnings = typeof globalThis & {
	allowExpectedWarnings: <T>(fn: () => T) => T
}

const allowExpectedWarnings = <T>(fn: () => T): T =>
	(globalThis as TGlobalWithWarnings).allowExpectedWarnings(fn)

describe('encryptedDataList.get API endpoint', () => {
	it('TASK-151: fixture does not export plaintext records or raw HMAC key bytes', () => {
		expect((fixture as Record<string, unknown>).ENCRYPTED_DATATABLE_PLAIN_RECORDS).toBeUndefined()
		expect((fixture as Record<string, unknown>).ENCRYPTED_DATATABLE_PLAIN_MAP).toBeUndefined()
		expect((fixture as Record<string, unknown>).DEMO_PRECOMPUTED_HMAC_KEY_BYTES).toBeUndefined()
		expect((fixture as Record<string, unknown>).getStaticEncryptedSearchIndex).toBeUndefined()
		expect(fixture.getStaticEncryptedRows()).toHaveLength(100)
	})

	it('generates 100 records and returns encrypted envelopes over the wire for authenticated sessions', async () => {
		const mockEvent: IMockH3Event = {
			node: {
				req: { url: '/api/encryptedDataList?pageNumber=1&pageSize=10', headers: AUTH_HEADERS },
				res: { setHeader: () => {} }
			}
		}

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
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
		const decName = await allowExpectedWarnings(() =>
			clientCipher.decryptField(firstRow.name, { recordId: firstRow.id, fieldName: 'name' })
		)
		expect(typeof decName).toBe('string')
		expect(String(decName).length).toBeGreaterThan(0)
	})

	it('TASK-151: does not leak rowCount to unauthenticated requests', async () => {
		const mockEvent: IMockH3Event = {
			node: {
				req: { url: '/api/encryptedDataList?pageNumber=1&pageSize=10' },
				res: { setHeader: () => {} }
			}
		}

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(result).toBeDefined()
		expect(result.rows).toHaveLength(10)
		expect(result.rowCount).toBeUndefined()
	})

	it('filters encrypted names using client-rewritten trigram tokens without server plaintext access', async () => {
		const rawFilter: IDataFilter = {
			operator: EDataFilterOperator.In,
			field: { name: 'Sophia' },
			active: true
		}
		const rewrittenFilter = await rewriteClientFilter(rawFilter)

		const mockEvent: IMockH3Event = {
			node: {
				req: {
					url: `/api/encryptedDataList?filter=${encodeURIComponent(JSON.stringify(rewrittenFilter))}`,
					headers: AUTH_HEADERS
				},
				res: { setHeader: () => {} }
			}
		}

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(result.rowCount).toBeGreaterThan(0)
		expect(result.rowCount).toBeLessThan(100)

		const clientCipher = new CWebCryptoEncryptionProvider(DEMO_ENCRYPTION_KEY)
		for (const row of result.rows) {
			const decName = await allowExpectedWarnings(() =>
				clientCipher.decryptField(row.name, { recordId: row.id, fieldName: 'name' })
			)
			expect(String(decName).toLowerCase()).toContain('sophia')
		}
	})

	it('filters encrypted names using client-rewritten blind-index exact match', async () => {
		const rawFilter: IDataFilter = {
			operator: EDataFilterOperator.Equal,
			field: { name: 'Elena Reyes' },
			active: true
		}
		const rewrittenFilter = await rewriteClientFilter(rawFilter)

		const mockEvent: IMockH3Event = {
			node: {
				req: {
					url: `/api/encryptedDataList?filter=${encodeURIComponent(JSON.stringify(rewrittenFilter))}`,
					headers: AUTH_HEADERS
				},
				res: { setHeader: () => {} }
			}
		}

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(result.rowCount).toBe(1)

		const clientCipher = new CWebCryptoEncryptionProvider(DEMO_ENCRYPTION_KEY)
		const decName = await allowExpectedWarnings(() =>
			clientCipher.decryptField(result.rows[0].name, {
				recordId: result.rows[0].id,
				fieldName: 'name'
			})
		)
		expect(decName).toBe('Elena Reyes')
	})

	it('fails closed when a plaintext filter targets an encrypted field', async () => {
		const plaintextFilter = JSON.stringify({
			operator: 'in',
			field: { name: 'Elena' },
			active: true
		})

		const mockEvent: IMockH3Event = {
			node: {
				req: {
					url: `/api/encryptedDataList?filter=${encodeURIComponent(plaintextFilter)}`,
					headers: AUTH_HEADERS
				},
				res: { setHeader: () => {} }
			}
		}

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(result.rowCount).toBe(0)
		expect(result.rows).toHaveLength(0)
	})

	it('integrates with decryptPageRows to seamlessly decrypt page data', async () => {
		const mockEvent: IMockH3Event = {
			node: {
				req: { url: '/api/encryptedDataList?pageNumber=1&pageSize=5', headers: AUTH_HEADERS },
				res: { setHeader: () => {} }
			}
		}

		const apiResponse = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(apiResponse.rows).toHaveLength(5)
		expect(apiResponse.rows[0].name.__encrypted).toBe(true)

		const decResult = await allowExpectedWarnings(() => decryptPageRows(apiResponse.rows as Record<string, unknown>[], {
			enabled: true,
			key: DEMO_ENCRYPTION_KEY,
			fields: ['name', 'email', 'salary']
		}))

		expect(decResult.decrypted).toBe(true)
		expect(decResult.rows).toHaveLength(5)
		expect(typeof decResult.rows[0].name).toBe('string')
		expect((decResult.rows[0].name as { __encrypted?: unknown }).__encrypted).toBeUndefined()
		expect(typeof decResult.rows[0].email).toBe('string')
		expect(typeof decResult.rows[0].salary).toBe('string')
		expect(apiResponse.rowCount).toBe(100)
	})

	it('TASK-124: serves paginated and searched rows from precomputed static fixture without request-time encryption or leaking blind-index tokens', async () => {
		const start = performance.now()
		const pageEvent: IMockH3Event = {
			node: {
				req: { url: '/api/encryptedDataList?pageNumber=2&pageSize=10', headers: AUTH_HEADERS },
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
				req: { url: '/api/encryptedDataList?search=zzzz_nonexistent_token_999', headers: AUTH_HEADERS },
				res: { setHeader: () => {} }
			}
		}
		const emptyResult = (await handler(emptySearchEvent as unknown as Parameters<typeof handler>[0])) as IDataResult
		expect(emptyResult.rowCount).toBe(0)
		expect(emptyResult.rows).toHaveLength(0)
	})
})
