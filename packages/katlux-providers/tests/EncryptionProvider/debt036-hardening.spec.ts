import { describe, it, expect, vi } from 'vitest'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { normalizeUrl } from '#providers/EncryptionProvider/AEncryptionProvider'
import { buildAadString } from '#providers/EncryptionProvider/reencryptDataset'
import {
	parseDateValue,
	computeDateBucket,
	computeSteppedBucket,
	compareSteppedBuckets,
	compareRangeBuckets
} from '#providers/EncryptionProvider/rangeBucketing'
import { normalizeFilterValue } from '#providers/utils/normalization'
import { compareEqual, evaluateFilter } from '#providers/utils/filterLogic'
import { sortData } from '#providers/utils/sortLogic'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'
import { EDataFilterOperator } from '#providers/types'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

describe('DEBT-036: Crypto & Search Hardening (PBKDF2, AAD, HMAC Framing, Normalization & Date/Bucket Precision)', () => {
	const passphrase = 'debt-036-test-passphrase-!@#'

	const makeDummyPbkdf2Envelope = (iter = 10_000, alg: string = 'AES-GCM'): IEncryptedPayload => ({
		__encrypted: true,
		alg,
		ciphertext: 'dGVzdC1jaXBoZXJ0ZXh0',
		iv: CKeyManager.toBase64(CKeyManager.randomBytes(alg.startsWith('AES-CBC') ? 16 : 12)),
		tag: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=',
		kdf: 'PBKDF2',
		salt: CKeyManager.toBase64(CKeyManager.randomBytes(16)),
		iter
	})

	// ── 1. PBKDF2 Salt Derivation Throttling & Bounding ──────────────────────
	describe('1. PBKDF2 Salt Derivation Throttling & Bounding', () => {
		it('rejects batch decryption with 50 distinct random salts under strict mode and non-strict DoS safety cap (WebCrypto GCM & CBC, NodeCrypto async & sync)', async () => {
			// Generate 50 genuine envelopes with 50 distinct random salts (each fresh provider derives a new random salt)
			const webProvider = new CWebCryptoEncryptionProvider(passphrase)
			const nodeProvider = new CNodeCryptoEncryptionProvider(passphrase)
			const cbcProvider = new CWebCryptoAESCBCProvider(passphrase)

			const gcmEnvs: IEncryptedPayload[] = []
			const cbcEnvs: IEncryptedPayload[] = []
			for (let i = 0; i < 50; i++) {
				const salt = CKeyManager.randomBytes(16)
				gcmEnvs.push(await new CWebCryptoEncryptionProvider(passphrase).encryptValue(`secret-${i}`, {
					kdfIterations: 1_000,
					kdfSalt: salt
				}))
				cbcEnvs.push(await new CWebCryptoAESCBCProvider(passphrase).encryptValue(`cbc-${i}`, {
					kdfIterations: 1_000,
					kdfSalt: salt
				}))
			}

			const webSpy = vi.spyOn(CKeyManager, 'deriveKey')

			await expect(
				webProvider.decrypt(gcmEnvs, { strict: true, allowedAlgorithms: ['AES-GCM'], allowInsecureKdf: false })
			).rejects.toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)

			// Non-strict 50 distinct random salts still hits safety cap
			await expect(
				webProvider.decrypt(gcmEnvs)
			).rejects.toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)

			// NodeCrypto async & sync also reject after the 5th distinct salt
			await expect(
				nodeProvider.decrypt(gcmEnvs, { strict: true })
			).rejects.toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)

			expect(() =>
				nodeProvider.decryptSync(gcmEnvs, { strict: true })
			).toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)

			// AES-CBC rejects excessive distinct salts
			await expect(
				cbcProvider.decrypt(cbcEnvs, { strict: true })
			).rejects.toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)

			// Verify fewer than 50 derivations were ever started across these runs
			expect(webSpy.mock.calls.length).toBeLessThan(30)
			webSpy.mockRestore()
		})

		it('allows large batches that share a bounded set of salts (<= 5 distinct salts) and queues moderate non-strict bursts safely', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(passphrase, { kdfIterations: 2_000 })
			const nodeProvider = new CNodeCryptoEncryptionProvider(passphrase, { kdfIterations: 2_000 })

			// 30 rows encrypted in one batch share 1 salt -> succeeds cleanly even with strict & maxSaltDerivations: 2
			const rows = Array.from({ length: 30 }, (_, i) => ({ id: i, secret: `msg-${i}` }))
			const encryptedWeb = await webProvider.encrypt(rows, { fields: ['secret'], kdfIterations: 2_000 })
			const decryptedWeb = await webProvider.decrypt(encryptedWeb, {
				fields: ['secret'],
				strict: true,
				maxSaltDerivations: 2
			})
			expect(decryptedWeb).toEqual(rows)

			const encryptedNode = nodeProvider.encryptSync(rows, { fields: ['secret'], kdfIterations: 2_000 })
			const decryptedNodeSync = nodeProvider.decryptSync(encryptedNode, {
				fields: ['secret'],
				strict: true,
				maxSaltDerivations: 5
			})
			expect(decryptedNodeSync).toEqual(rows)

			// 7 distinct salts (between default 5 and hard safety cap 20) in non-strict mode queues safely & succeeds
			const distinctItems: any[] = []
			for (let i = 0; i < 7; i++) {
				const freshProvider = new CWebCryptoEncryptionProvider(passphrase, { kdfIterations: 2_000 })
				distinctItems.push(await freshProvider.encryptValue(`item-${i}`, { kdfIterations: 2_000 }))
			}
			const nonStrictReader = new CWebCryptoEncryptionProvider(passphrase)
			const res = await nonStrictReader.decrypt(distinctItems)
			expect(res).toEqual(distinctItems.map((_, i) => `item-${i}`))

			// Explicit maxSaltDerivations overrides even in non-strict mode
			const cappedReader = new CWebCryptoEncryptionProvider(passphrase)
			await expect(
				cappedReader.decrypt(distinctItems, { maxSaltDerivations: 4 })
			).rejects.toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)
		})
	})

	// ── 2. OWASP PBKDF2 600,000 Iteration Ceiling (1,000,000 Default) ────────
	describe('2. OWASP PBKDF2 Iteration Ceiling (1,000,000 Default)', () => {
		it('permits OWASP 600,000 iterations by default across WebCrypto, AES-CBC, and NodeCrypto', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(passphrase)
			const cbcProvider = new CWebCryptoAESCBCProvider(passphrase)
			const nodeProvider = new CNodeCryptoEncryptionProvider(passphrase)

			const webEnv = await webProvider.encryptValue('owasp-gcm', { kdfIterations: 600_000 })
			expect(webEnv.iter).toBe(600_000)
			expect(await webProvider.decryptValue(webEnv)).toBe('owasp-gcm')
			expect(nodeProvider.decryptValueSync(webEnv)).toBe('owasp-gcm')
			expect(await nodeProvider.decryptValue(webEnv)).toBe('owasp-gcm')

			const cbcEnv = await cbcProvider.encryptValue('owasp-cbc', { kdfIterations: 600_000 })
			expect(cbcEnv.iter).toBe(600_000)
			expect(await cbcProvider.decryptValue(cbcEnv)).toBe('owasp-cbc')

			// 650,000 iterations must not be silently clamped to 600,000
			const env650 = nodeProvider.encryptValueSync('above-600k', { kdfIterations: 650_000 })
			expect(env650.iter).toBe(650_000)
			expect(nodeProvider.decryptValueSync(env650)).toBe('above-600k')
		}, 15_000)

		it('rejects envelopes exceeding 1,000,000 iterations by default across all providers', async () => {
			const overCeiling = makeDummyPbkdf2Envelope(1_000_001)
			const overCbcCeiling = makeDummyPbkdf2Envelope(1_000_001, 'AES-CBC-256+HMAC-SHA-256')

			await expect(new CWebCryptoEncryptionProvider(passphrase).decryptValue(overCeiling)).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
			await expect(new CWebCryptoAESCBCProvider(passphrase).decryptValue(overCbcCeiling)).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
			await expect(new CNodeCryptoEncryptionProvider(passphrase).decryptValue(overCeiling)).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
			expect(() => new CNodeCryptoEncryptionProvider(passphrase).decryptValueSync(overCeiling)).toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
		})
	})

	// ── 3. Date Timestamp Heuristic & Timezone-Naïve UTC Parsing ─────────────
	describe('3. Date Timestamp Heuristic & Timezone-Naïve UTC Parsing', () => {
		it('distinguishes negative pre-1973 ms timestamps vs unix seconds without multiplication overflow', () => {
			// 1960-01-01T00:00:00.000Z in milliseconds
			const ms1960 = -315619200000
			const parsedMs1960 = parseDateValue(ms1960)
			expect(parsedMs1960).not.toBeNull()
			expect(parsedMs1960!.toISOString()).toBe('1960-01-01T00:00:00.000Z')
			expect(computeDateBucket(ms1960, 'month', { sensitivity: 'standard' })).toBe('1960-01')

			// 1960-01-01T00:00:00.000Z in seconds
			const sec1960 = -315619200
			expect(parseDateValue(sec1960)!.toISOString()).toBe('1960-01-01T00:00:00.000Z')
			expect(computeDateBucket(sec1960, 'month', { sensitivity: 'standard' })).toBe('1960-01')

			// Pre-1973 / post-1966 ms boundary timestamps (1971-01-01 & 1968-01-01)
			const ms1971 = Date.UTC(1971, 0, 1) // 31_536_000_000
			expect(parseDateValue(ms1971)!.toISOString()).toBe('1971-01-01T00:00:00.000Z')
			expect(computeDateBucket(Date.UTC(1968, 0, 1), 'year', { sensitivity: 'standard' })).toBe('1968')

			// Positive modern seconds vs ms timestamps (2023-11-14T22:13:20.000Z)
			expect(parseDateValue(1700000000)!.toISOString()).toBe('2023-11-14T22:13:20.000Z')
			expect(parseDateValue(1700000000000)!.toISOString()).toBe('2023-11-14T22:13:20.000Z')
		})

		it('parses timezone-naïve date strings deterministically as UTC while respecting explicit offsets', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			// Without timezone offset -> strictly UTC regardless of local machine TZ
			expect(parseDateValue('2023-05-15 00:30:00')!.toISOString()).toBe('2023-05-15T00:30:00.000Z')
			expect(parseDateValue('2023-05-15T00:30:00')!.toISOString()).toBe('2023-05-15T00:30:00.000Z')
			expect(computeDateBucket('2023-05-15 00:30:00', 'day', { sensitivity: 'standard', allowNarrowGranularity: true })).toBe('2023-05-15')
			expect(computeDateBucket('2023-05-01 00:30:00', 'month', { sensitivity: 'standard' })).toBe('2023-05')

			// Explicit positive offset shifts into prior UTC calendar day as expected
			expect(parseDateValue('2023-05-15T00:30:00+03:00')!.toISOString()).toBe('2023-05-14T21:30:00.000Z')
			expect(computeDateBucket('2023-05-15T00:30:00+03:00', 'day', { sensitivity: 'standard', allowNarrowGranularity: true })).toBe('2023-05-14')
			warnSpy.mockRestore()

			// Stage 2 filterLogic date comparison also treats naive datetime as UTC
			const matchBetween = evaluateFilter(
				{
					and: [
						{ operator: EDataFilterOperator.GreaterThanOrEqual, field: { createdAt: '2023-05-15T00:30:00Z' }, active: true },
						{ operator: EDataFilterOperator.LessThanOrEqual, field: { createdAt: '2023-05-15T00:30:00Z' }, active: true }
					],
					active: true
				},
				{ createdAt: '2023-05-15 00:30:00' }
			)
			expect(matchBetween).toBe(true)

			const mismatchEarlier = evaluateFilter(
				{ operator: EDataFilterOperator.LessThan, field: { createdAt: '2023-05-15T00:30:00Z' }, active: true },
				{ createdAt: '2023-05-15 00:30:00' }
			)
			expect(mismatchEarlier).toBe(false)
		})
	})

	// ── 4. Numeric Stepped Bucket Mathematical Sorting ───────────────────────
	describe('4. Numeric Stepped Bucket Mathematical Sorting', () => {
		it('orders stepped bucket strings mathematically rather than lexicographically', () => {
			expect(compareSteppedBuckets('25000-49999', '100000-124999')).toBeLessThan(0)
			expect(compareSteppedBuckets('100000-124999', '25000-49999')).toBeGreaterThan(0)

			const unsortedBuckets = ['100000-124999', '0-24999', '25000-49999', '-25000--1', '75000-99999']
			const sortedAsc = [...unsortedBuckets].sort(compareSteppedBuckets)
			expect(sortedAsc).toEqual(['-25000--1', '0-24999', '25000-49999', '75000-99999', '100000-124999'])

			// compareRangeBuckets handles stepped & tier configs directly
			expect(compareRangeBuckets('25000-49999', '100000-124999', { type: 'stepped', step: 25000 })).toBeLessThan(0)
			expect(compareRangeBuckets('<0', '>=50000', { type: 'tier', thresholds: [0, 25000, 50000] })).toBeLessThan(0)
		})

		it('sorts pre-encrypted shadow-bucketed rows mathematically in sortData, CFlatClientDataProvider, and CTreeClientDataProvider', async () => {
			const dataKey = CKeyManager.randomBytes(32)
			const cipher = new CWebCryptoEncryptionProvider(dataKey)
			const config = { type: 'stepped' as const, step: 25000, sensitivity: 'financial' as const, allowSensitiveBucket: true }

			// Plain sortData usage on bucket values
			const bucketRows = [
				{ id: 1, salary_bucket: computeSteppedBucket(110000, 25000, 0, { sensitivity: 'financial', allowSensitiveBucket: true }) },
				{ id: 2, salary_bucket: computeSteppedBucket(30000, 25000, 0, { sensitivity: 'financial', allowSensitiveBucket: true }) },
				{ id: 3, salary_bucket: computeSteppedBucket(12000, 25000, 0, { sensitivity: 'financial', allowSensitiveBucket: true }) }
			]
			const sortedAsc = sortData([{ field: 'salary_bucket', direction: 'asc' }], bucketRows, {
				rangeBuckets: { salary_bucket: config }
			})
			expect(sortedAsc.map(r => r.salary_bucket)).toEqual(['0-24999', '25000-49999', '100000-124999'])

			const sortedDesc = sortData([{ field: 'salary_bucket', direction: 'desc' }], bucketRows, {
				rangeBuckets: { salary_bucket: config }
			})
			expect(sortedDesc.map(r => r.salary_bucket)).toEqual(['100000-124999', '25000-49999', '0-24999'])

			// End-to-end CFlatClientDataProvider without decryptedCache sorting via pre-encrypted _bucket shadow columns
			const preEncryptedRows = await Promise.all([
				{ id: 'high', parentId: null, salary: 110000 },
				{ id: 'mid', parentId: null, salary: 30000 },
				{ id: 'low', parentId: null, salary: 12000 }
			].map(async r => ({
				id: r.id,
				parentId: r.parentId,
				salary: await cipher.encryptField(r.salary, { recordId: r.id, fieldName: 'salary' }),
				salary_bucket: computeSteppedBucket(r.salary, 25000, 0, { sensitivity: 'financial', allowSensitiveBucket: true })
			})))

			const flatDp = new CFlatClientDataProvider({
				idKey: 'id',
				encryption: {
					enabled: true,
					key: dataKey,
					preEncrypted: true,
					decryptedCache: false,
					fields: ['salary'],
					rangeBuckets: { salary: config }
				}
			})
			await flatDp.setData(preEncryptedRows)
			flatDp.setSortList([{ field: 'salary', direction: 'asc' }])
			await flatDp.loadPageData()
			expect(flatDp.pageData.map((r: any) => r.id)).toEqual(['low', 'mid', 'high'])

			// CTreeClientDataProvider uses the same mathematical bucket comparator
			const treeDp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				encryption: {
					enabled: true,
					key: dataKey,
					preEncrypted: true,
					decryptedCache: false,
					fields: ['salary'],
					rangeBuckets: { salary: config }
				}
			})
			await treeDp.setData(preEncryptedRows)
			treeDp.setSortList([{ field: 'salary', direction: 'asc' }])
			await treeDp.loadPageData()
			expect(treeDp.pageData.map((r: any) => r.id)).toEqual(['low', 'mid', 'high'])
		})
	})

	// ── 5. Length-Prefixed HMAC Blind Index Framing & Object Equality Guard ───
	describe('5. Length-Prefixed HMAC Framing & Object Equality Guard', () => {
		it('prevents delimiter collisions in computeBlindIndex via length-prefixed HMAC framing', async () => {
			const hmacKey = await globalThis.crypto.subtle.generateKey(
				{ name: 'HMAC', hash: 'SHA-256' },
				false,
				['sign']
			)

			// Previously 'a:eq:eq:x' vs 'a:eq:eq:x' could collide when colons appeared inside field or value
			const tokenA = await CKeyManager.computeBlindIndex('x', hmacKey, { field: 'a:eq', type: 'eq' })
			const tokenB = await CKeyManager.computeBlindIndex('eq:x', hmacKey, { field: 'a', type: 'eq' })
			expect(tokenA).not.toBe(tokenB)

			// Kid/field colon ambiguity also eliminated
			const kidA = await CKeyManager.computeBlindIndex('val', hmacKey, { kid: 'k', field: 'a:b', type: 'eq' })
			const kidB = await CKeyManager.computeBlindIndex('val', hmacKey, { kid: 'k:a', field: 'b', type: 'eq' })
			expect(kidA).not.toBe(kidB)

			// Embedded pipe framing attack cannot forge another tuple
			const pipeA = await CKeyManager.computeBlindIndex('x|2:tri|1:y', hmacKey, { field: 'email', type: 'eq' })
			const pipeB = await CKeyManager.computeBlindIndex('y', hmacKey, { field: 'email|2:eq|1:x', type: 'tri' })
			expect(pipeA).not.toBe(pipeB)

			// Positive case: identical tuple remains 100% deterministic
			const repeatA = await CKeyManager.computeBlindIndex('x', hmacKey, { field: 'a:eq', type: 'eq' })
			expect(tokenA).toBe(repeatA)
		})

		it('prevents objects from collapsing into "[object Object]" in normalizeFilterValue and compareEqual', () => {
			const objA = { a: 1 }
			const objB = { b: 2 }

			const normA = normalizeFilterValue(objA)
			const normB = normalizeFilterValue(objB)
			expect(normA).not.toBe('[object object]')
			expect(normA).not.toBe('[object Object]')
			expect(normA).not.toBe(normB)

			// Canonical key ordering: { a: 1, b: 2 } === { b: 2, a: 1 }
			expect(normalizeFilterValue({ a: 1, b: 2 })).toBe(normalizeFilterValue({ b: 2, a: 1 }))

			// Object never falsely matches "[object Object]" string in filterLogic
			expect(compareEqual(objA, '[object Object]')).toBe(false)

			// Non-serializable inputs (circular objects / functions) throw explicit errors instead of opaque strings
			const circular: any = {}
			circular.self = circular
			expect(() => normalizeFilterValue(circular)).toThrow()
			expect(() => normalizeFilterValue(() => 'fn')).toThrow(TypeError)
		})
	})

	// ── 6. AAD Delimiter Escaping & URL Query Parameter Isolation ────────────
	describe('6. AAD Delimiter Escaping & Tracking Parameter Differentiation', () => {
		it('escapes pipes and colons in recordId, field names, and aadFields consistently across AEncryptionProvider and buildAadString', async () => {
			const rawKey = CKeyManager.randomBytes(32)
			const webCipher = new CWebCryptoEncryptionProvider(rawKey)
			const nodeCipher = new CNodeCryptoEncryptionProvider(rawKey)

			// Craft two rows whose naive unescaped concatenation `aad:|record:${id}|field:${field}` would collide
			const rowA = { id: 'user|field:ssn', secret: 'val-A', tenant: 'org:1' }
			const rowB = { id: 'user', 'ssn|field:secret': 'val-B', tenant: 'org:1' }

			const aadA = buildAadString(rowA, 'secret', undefined, ['tenant'])
			const aadB = buildAadString(rowB, 'secret', undefined, ['tenant'])
			expect(aadA).not.toBe(aadB)
			expect(aadA).toContain('|record:user%7Cfield%3Assn')
			expect(aadA).toContain('|ctx:tenant=s:org%3A1')

			// Positive case: row with delimiters in id & aadFields round-trips across WebCrypto & NodeCrypto
			const encrypted = await webCipher.encrypt(rowA, { fields: ['secret'], aadFields: ['tenant'] })
			expect(await webCipher.decrypt(encrypted, { fields: ['secret'], aadFields: ['tenant'], strict: true })).toEqual(rowA)
			expect(nodeCipher.decryptSync(encrypted, { fields: ['secret'], aadFields: ['tenant'], strict: true })).toEqual(rowA)

			// Negative case: ciphertext crafted with naive swapped record/field framing cannot decrypt under escaped AAD
			const collidingRow1 = { id: '1|field:a', b: 'secret-payload' }
			const collidingRow2 = { id: '1', 'a|field:b': 'secret-payload' }
			const enc1 = await webCipher.encrypt(collidingRow1, { fields: ['b'] })
			const swapped = { id: collidingRow2.id, b: enc1.b }
			await expect(
				webCipher.decrypt(swapped, { fields: ['b'], strict: true })
			).rejects.toThrow()
		})

		it('preserves query parameters including ?t=, ?_t=, ?cb=, ?timestamp=, and ?_= by default unless explicitly configured to strip', async () => {
			// ?t=1 and ?t=2 MUST normalize to distinct AAD URLs
			const urlT1 = normalizeUrl('/api/items?t=1')
			const urlT2 = normalizeUrl('/api/items?t=2')
			expect(urlT1).toBe('/api/items?t=1')
			expect(urlT2).toBe('/api/items?t=2')
			expect(urlT1).not.toBe(urlT2)

			// Cache-busting / timestamp params are preserved by default (no unconditional stripping)
			expect(normalizeUrl('/api/items?_t=111&page=1')).toBe('/api/items?_t=111&page=1')
			expect(normalizeUrl('/api/items?_t=111&page=1')).not.toBe(normalizeUrl('/api/items?_t=222&page=1'))
			expect(normalizeUrl('/api/items?cb=1&timestamp=2&_=3&_t=4')).toBe('/api/items?_=3&_t=4&cb=1&timestamp=2')

			// Explicit stripQueryParams opts into stripping specific parameters
			expect(normalizeUrl('/api/items?_t=111&page=1', { stripQueryParams: ['_t'] })).toBe('/api/items?page=1')
			expect(normalizeUrl('/api/items?_t=111&page=1', { stripQueryParams: ['_t'] })).toBe(
				normalizeUrl('/api/items?_t=222&page=1', { stripQueryParams: ['_t'] })
			)

			// Request AAD binding rejects cross-parameter ?t= and ?_t= replay by default
			const rawKey = CKeyManager.randomBytes(32)
			const cipher = new CWebCryptoEncryptionProvider(rawKey)
			const payloadEnv = await cipher.encryptValue({ token: 'abc' }, {
				url: '/api/items?t=1&_t=111',
				method: 'GET',
				bindRequestContextAad: true
			})
			expect(await cipher.decryptValue(payloadEnv, {
				url: '/api/items?t=1&_t=111',
				method: 'GET',
				bindRequestContextAad: true
			})).toEqual({ token: 'abc' })
			await expect(cipher.decryptValue(payloadEnv, {
				url: '/api/items?t=2&_t=111',
				method: 'GET',
				bindRequestContextAad: true
			})).rejects.toThrow()
			await expect(cipher.decryptValue(payloadEnv, {
				url: '/api/items?t=1&_t=222',
				method: 'GET',
				bindRequestContextAad: true
			})).rejects.toThrow()
		})
	})
})

