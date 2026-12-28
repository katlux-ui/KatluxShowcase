import { Readable } from 'node:stream'
import { createEvent } from 'h3'
import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import handler from '~/server/api/encryptedDataList.get'
import postHandler from '~/server/api/encryptedDataList.post'
import sessionHandler from '~/server/api/demoCryptoSession.get'
import {
	DEMO_SESSION_COOKIE_NAME,
	getDemoHmacKey,
	getDemoServerPassphrase,
	issueDemoSessionToken,
	resetRuntimeDemoSessionSecret,
	verifyDemoSessionToken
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
	const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(getDemoHmacKey(), {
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
		res: {
			getHeader: (name: string) => string | string[] | undefined
			setHeader: (name: string, val: string | string[]) => void
			headers: Record<string, string | string[]>
		}
	}
}

function createMockH3Event(url: string, headers?: Record<string, string>): IMockH3Event {
	const resHeaders: Record<string, string | string[]> = {}
	return {
		node: {
			req: { url, headers },
			res: {
				headers: resHeaders,
				getHeader: (name: string) => resHeaders[name.toLowerCase()],
				setHeader: (name: string, val: string | string[]) => {
					resHeaders[name.toLowerCase()] = val
				}
			}
		}
	}
}

type TGlobalWithWarnings = typeof globalThis & {
	allowExpectedWarnings: <T>(fn: () => T) => T
}

const allowExpectedWarnings = <T>(fn: () => T): T =>
	(globalThis as TGlobalWithWarnings).allowExpectedWarnings(fn)

describe('encryptedDataList.get API endpoint', () => {
	let authHeaders: Record<string, string>

	beforeAll(async () => {
		await fixture.getStaticEncryptedRows()
	})

	beforeEach(async () => {
		authHeaders = { 'x-demo-session': await issueDemoSessionToken() }
	})

	it('TASK-151: fixture does not export plaintext records or raw HMAC key bytes', async () => {
		expect((fixture as Record<string, unknown>).ENCRYPTED_DATATABLE_PLAIN_RECORDS).toBeUndefined()
		expect((fixture as Record<string, unknown>).ENCRYPTED_DATATABLE_PLAIN_MAP).toBeUndefined()
		expect((fixture as Record<string, unknown>).DEMO_PRECOMPUTED_HMAC_KEY_BYTES).toBeUndefined()
		expect((fixture as Record<string, unknown>).getStaticEncryptedSearchIndex).toBeUndefined()
		expect(await fixture.getStaticEncryptedRows()).toHaveLength(100)
	})

	it('demoCryptoSession.get issues unique per-session HttpOnly signed cookies without impersonating ephemeral key exchange', async () => {
		const event1 = createMockH3Event('/api/demoCryptoSession')
		const event2 = createMockH3Event('/api/demoCryptoSession')

		const body1 = await sessionHandler(event1 as unknown as Parameters<typeof sessionHandler>[0]) as Record<string, unknown>
		const body2 = await sessionHandler(event2 as unknown as Parameters<typeof sessionHandler>[0]) as Record<string, unknown>

		expect(body1).toEqual({
			key: getDemoServerPassphrase(),
			hmacKey: getDemoHmacKey(),
			mode: 'public-sandbox-fixture',
			ephemeral: false,
		})
		expect(body2).toEqual(body1)
		expect(body1.sessionToken).toBeUndefined()
		expect(body1.token).toBeUndefined()

		expect(event1.node.res.getHeader('cache-control')).toBe('no-store')

		const setCookie1 = event1.node.res.getHeader('set-cookie')
		const setCookie2 = event2.node.res.getHeader('set-cookie')
		const rawCookie1 = Array.isArray(setCookie1) ? setCookie1[0] : String(setCookie1 ?? '')
		const rawCookie2 = Array.isArray(setCookie2) ? setCookie2[0] : String(setCookie2 ?? '')

		expect(rawCookie1).toContain(`${DEMO_SESSION_COOKIE_NAME}=`)
		expect(rawCookie1).toContain('HttpOnly')
		expect(rawCookie1).not.toContain('katlux-demo-session-v1')
		expect(rawCookie2).toContain(`${DEMO_SESSION_COOKIE_NAME}=`)

		const token1 = rawCookie1.split(';')[0].slice(`${DEMO_SESSION_COOKIE_NAME}=`.length)
		const token2 = rawCookie2.split(';')[0].slice(`${DEMO_SESSION_COOKIE_NAME}=`.length)
		expect(token1).not.toBe(token2)
		expect(await verifyDemoSessionToken(token1)).toBe(true)
		expect(await verifyDemoSessionToken(token2)).toBe(true)

		// Cookie issued by demoCryptoSession.get authenticates /api/encryptedDataList
		const apiEvent = createMockH3Event('/api/encryptedDataList?pageNumber=1&pageSize=10', {
			cookie: `${DEMO_SESSION_COOKIE_NAME}=${token1}`
		})
		const apiResult = (await handler(apiEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(apiResult.rowCount).toBe(100)
		expect(apiResult.rows).toHaveLength(10)
	})

	it('generates 100 records and returns encrypted envelopes over the wire for authenticated sessions', async () => {
		const mockEvent = createMockH3Event('/api/encryptedDataList?pageNumber=1&pageSize=10', authHeaders)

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
		const clientCipher = new CWebCryptoEncryptionProvider(getDemoServerPassphrase())
		const decName = await allowExpectedWarnings(() =>
			clientCipher.decryptField(firstRow.name, { recordId: firstRow.id, fieldName: 'name' })
		)
		expect(typeof decName).toBe('string')
		expect(String(decName).length).toBeGreaterThan(0)
	})

	it('TASK-151: does not leak rowCount to unauthenticated requests', async () => {
		const mockEvent = createMockH3Event('/api/encryptedDataList?pageNumber=1&pageSize=10')

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(result).toBeDefined()
		expect(result.rows).toHaveLength(10)
		expect(result.rowCount).toBeUndefined()
	})

	it('rejects legacy static, tampered, malformed, expired, and rotated session tokens without leaking rowCount or plaintext', async () => {
		const validToken = await issueDemoSessionToken()
		const parts = validToken.split('.')
		const tamperedPayloadToken = `${parts[0]}.${Number(parts[1]) + 1000}.${parts[2]}`
		const tamperedSigToken = `${parts[0]}.${parts[1]}.${'0'.repeat(64)}`
		const expiredToken = await issueDemoSessionToken(-1000)

		const invalidTokens = [
			'katlux-demo-session-v1',
			tamperedPayloadToken,
			tamperedSigToken,
			expiredToken,
			'malformed.token',
			'',
		]

		for (const badToken of invalidTokens) {
			expect(await verifyDemoSessionToken(badToken)).toBe(false)

			const headerEvent = createMockH3Event('/api/encryptedDataList?pageNumber=1&pageSize=5', {
				'x-demo-session': badToken
			})
			const headerResult = (await handler(headerEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
			expect(headerResult.rowCount).toBeUndefined()
			expect(headerResult.rows).toHaveLength(5)
			expect(headerResult.rows[0].name.__encrypted).toBe(true)

			const cookieEvent = createMockH3Event('/api/encryptedDataList?pageNumber=1&pageSize=5', {
				cookie: `${DEMO_SESSION_COOKIE_NAME}=${badToken}`
			})
			const cookieResult = (await handler(cookieEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
			expect(cookieResult.rowCount).toBeUndefined()
			expect(cookieResult.rows).toHaveLength(5)
			expect(cookieResult.rows[0].name.__encrypted).toBe(true)
		}

		// Rotating the runtime-ephemeral signing secret invalidates previously issued tokens
		resetRuntimeDemoSessionSecret()
		expect(await verifyDemoSessionToken(validToken)).toBe(false)
		const rotatedEvent = createMockH3Event('/api/encryptedDataList?pageNumber=1&pageSize=5', {
			cookie: `${DEMO_SESSION_COOKIE_NAME}=${validToken}`
		})
		const rotatedResult = (await handler(rotatedEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(rotatedResult.rowCount).toBeUndefined()
	})

	it('filters encrypted names using client-rewritten trigram tokens without server plaintext access', async () => {
		const rawFilter: IDataFilter = {
			operator: EDataFilterOperator.In,
			field: { name: 'Sophia' },
			active: true
		}
		const rewrittenFilter = await rewriteClientFilter(rawFilter)

		const mockEvent = createMockH3Event(
			`/api/encryptedDataList?filter=${encodeURIComponent(JSON.stringify(rewrittenFilter))}`,
			authHeaders
		)

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(result.rowCount).toBeGreaterThan(0)
		expect(result.rowCount).toBeLessThan(100)

		const clientCipher = new CWebCryptoEncryptionProvider(getDemoServerPassphrase())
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

		const mockEvent = createMockH3Event(
			`/api/encryptedDataList?filter=${encodeURIComponent(JSON.stringify(rewrittenFilter))}`,
			authHeaders
		)

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(result.rowCount).toBe(1)

		const clientCipher = new CWebCryptoEncryptionProvider(getDemoServerPassphrase())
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

		const mockEvent = createMockH3Event(
			`/api/encryptedDataList?filter=${encodeURIComponent(plaintextFilter)}`,
			authHeaders
		)

		const result = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(result.rowCount).toBe(0)
		expect(result.rows).toHaveLength(0)
	})

	it('integrates with decryptPageRows to seamlessly decrypt page data', async () => {
		const mockEvent = createMockH3Event('/api/encryptedDataList?pageNumber=1&pageSize=5', authHeaders)

		const apiResponse = (await handler(mockEvent as unknown as Parameters<typeof handler>[0])) as IDataResult<IEncryptedTestRow>
		expect(apiResponse.rows).toHaveLength(5)
		expect(apiResponse.rows[0].name.__encrypted).toBe(true)

		const decResult = await allowExpectedWarnings(() => decryptPageRows(apiResponse.rows as Record<string, unknown>[], {
			enabled: true,
			key: getDemoServerPassphrase(),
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
		const pageEvent = createMockH3Event('/api/encryptedDataList?pageNumber=2&pageSize=10', authHeaders)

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
		const emptySearchEvent = createMockH3Event('/api/encryptedDataList?search=zzzz_nonexistent_token_999', authHeaders)
		const emptyResult = (await handler(emptySearchEvent as unknown as Parameters<typeof handler>[0])) as IDataResult
		expect(emptyResult.rowCount).toBe(0)
		expect(emptyResult.rows).toHaveLength(0)
	})

	it('accepts POST JSON-body queries on /api/encryptedDataList with structured blind-index filters', async () => {
		const rewrittenFilter = await rewriteClientFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'Elena' },
			active: true
		})
		const postBody = JSON.stringify({
			pageNumber: 1,
			pageSize: 5,
			filter: rewrittenFilter
		})
		const req = Object.assign(Readable.from([Buffer.from(postBody)]), {
			url: '/api/encryptedDataList',
			method: 'POST',
			headers: {
				...authHeaders,
				'content-type': 'application/json',
				'content-length': String(Buffer.byteLength(postBody))
			}
		})
		const resHeaders: Record<string, string | string[]> = {}
		const res = {
			headers: resHeaders,
			getHeader: (name: string) => resHeaders[name.toLowerCase()],
			setHeader: (name: string, val: string | string[]) => {
				resHeaders[name.toLowerCase()] = val
			}
		}
		const postEvent = createEvent(req as unknown as Parameters<typeof createEvent>[0], res as unknown as Parameters<typeof createEvent>[1])

		const result = (await postHandler(postEvent)) as IDataResult
		expect(result.rows.length).toBeGreaterThan(0)
		expect(result.rows.length).toBeLessThanOrEqual(5)
		expect(result.rowCount).toBeGreaterThan(0)
		expect(result.rowCount).toBeLessThan(100)
	})
})
