import { describe, it, expect, beforeEach } from 'vitest'
import {
	rewriteEncryptedFilters,
	CWebCryptoEncryptionProvider,
	type IBlindIndexKeyring
} from '#providers/EncryptionProvider'
import { EDataFilterOperator, type IDataFilter } from '#providers/types'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'

async function createHmacKey(secret = 'test-secret-key-material'): Promise<CryptoKey> {
	const enc = new TextEncoder()
	return crypto.subtle.importKey(
		'raw',
		enc.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign', 'verify']
	)
}

describe('Server-Side Data Providers Encrypted Query Rewriting Middleware', () => {
	let keyring: IBlindIndexKeyring

	beforeEach(async () => {
		const keyV1 = await createHmacKey('hmac-secret-v1-2025')
		const keyV2 = await createHmacKey('hmac-secret-v2-2026')
		keyring = {
			activeKid: 'v2',
			keys: {
				v1: { key: keyV1, status: 'search-only' },
				v2: { key: keyV2, status: 'active' }
			}
		}
	})

	describe('1. Exact Match & Set Membership Rewriting (==, !=, in, nin)', () => {
		it('translates exact match to blind index column and computes candidate tokens across keyrings', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: { name: 'Alexander' },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: {
					name: { keyring, column: 'name_bidx' }
				}
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					name_bidx: expect.any(Array)
				},
				active: true
			})

			const candidates = (rewritten.filters as any).field.name_bidx
			expect(candidates.length).toBe(2) // active v2 + search-only v1
			expect(rewritten.totalCandidateTokens).toBe(2)
		})

		it('rewrites direct field descriptors (field: string) with in / nin operators', async () => {
			const directFilter: any = {
				field: 'email',
				operator: '==',
				value: 'alexander@corp.sec',
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(directFilter, {
				blindIndexFields: {
					email: keyring
				}
			})

			expect(rewritten.filters).toMatchObject({
				field: 'email_bidx',
				operator: 'in',
				value: expect.any(Array),
				active: true
			})

			expect((rewritten.filters as any).value.length).toBe(2)
		})

		it('rewrites negation (!=, nin) targeting blind index columns', async () => {
			const filterNeq: IDataFilter = {
				operator: EDataFilterOperator.NotEqual,
				field: { email: 'malicious@hacker.net' },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filterNeq, {
				blindIndexFields: {
					email: keyring
				}
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.NotIn,
				field: {
					email_bidx: expect.any(Array)
				},
				active: true
			})
		})
	})

	describe('2. Substring Search Rewriting (contains, like)', () => {
		it('translates substring contains filter to trigram column with hashed candidate slices', async () => {
			const filter: IDataFilter = {
				operator: 'contains' as any,
				field: { name: 'Elena' },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				trigramFields: {
					name: { keyring, column: 'name_trigrams' }
				}
			})

			// Multi-key keyring: outputs an OR conjunction grouping trigram tokens per key
			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.Or,
				field: [
					{
						operator: 'contains',
						field: {
							name_trigrams: expect.any(Array)
						},
						active: true
					},
					{
						operator: 'contains',
						field: {
							name_trigrams: expect.any(Array)
						},
						active: true
					}
				],
				active: true
			})

			const branches = (rewritten.filters as any).field
			// 'elena' has 3 trigrams per key ('ele', 'len', 'ena') across 2 keys = 6 total tokens
			expect(branches[0].field.name_trigrams.length).toBe(3)
			expect(branches[1].field.name_trigrams.length).toBe(3)
			expect(rewritten.totalCandidateTokens).toBe(6)
		})

		it('rewrites direct field descriptor format for substring contains', async () => {
			const directFilter: any = {
				field: 'name',
				operator: 'contains',
				value: 'Sophia',
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(directFilter, {
				trigramFields: {
					name: { keyring, column: 'name_trigrams' }
				}
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.Or,
				field: [
					{
						field: 'name_trigrams',
						operator: 'contains',
						value: expect.any(Array),
						active: true
					},
					{
						field: 'name_trigrams',
						operator: 'contains',
						value: expect.any(Array),
						active: true
					}
				],
				active: true
			})
		})

		it('enforces ERR_TRIGRAM_QUERY_TOO_SHORT when search query has fewer than 3 characters', async () => {
			const shortFilter: IDataFilter = {
				operator: 'contains' as any,
				field: { name: 'Al' },
				active: true
			}

			await expect(
				rewriteEncryptedFilters(shortFilter, {
					trigramFields: {
						name: { keyring, column: 'name_trigrams' }
					}
				})
			).rejects.toThrow('ERR_TRIGRAM_QUERY_TOO_SHORT')
		})

		it('applies cryptographic domain separation (field:tri:trigram)', async () => {
			const nameFilter: IDataFilter = {
				operator: 'contains' as any,
				field: { name: 'Corp' },
				active: true
			}
			const emailFilter: IDataFilter = {
				operator: 'contains' as any,
				field: { email: 'Corp' },
				active: true
			}

			const rewrittenName = await rewriteEncryptedFilters(nameFilter, {
				trigramFields: { name: { keyring, column: 'name_trigrams' } }
			})
			const rewrittenEmail = await rewriteEncryptedFilters(emailFilter, {
				trigramFields: { email: { keyring, column: 'email_trigrams' } }
			})

			const nameTokens = (rewrittenName.filters as any).field[0].field.name_trigrams
			const emailTokens = (rewrittenEmail.filters as any).field[0].field.email_trigrams

			// Even with identical query 'Corp', field domain separation produces different HMACs
			expect(nameTokens).not.toEqual(emailTokens)
		})
	})

	describe('3. Range Filtering Rewriting via Shadow Bucketing (<, <=, >, >=, between)', () => {
		it('translates range operators to shadow bucket columns with candidate bucket tokens', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.GreaterThanOrEqual,
				field: { salary: 82000 },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, sensitivity: 'financial', allowSensitiveBucket: true }
				},
				knownBuckets: {
					salary: ['0-24999', '25000-49999', '50000-74999', '75000-99999', '100000-124999']
				}
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					salary_bucket: ['75000-99999', '100000-124999']
				},
				active: true
			})
		})

		it('rewrites direct descriptor format for range queries into bucket IN filters', async () => {
			const directFilter: any = {
				field: 'salary',
				operator: '>',
				value: 80000,
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(directFilter, {
				rangeBucketFields: {
					salary: {
						column: 'salary_tier_bucket',
						allowSensitiveBucket: true,
						sensitivity: 'financial',
						config: { type: 'tier', thresholds: [0, 50000, 100000, 200000] }
					}
				}
			})

			expect(rewritten.filters).toMatchObject({
				field: 'salary_tier_bucket',
				operator: 'in',
				value: ['50000-99999', '100000-199999', '>=200000'],
				active: true
			})
		})

		it('throws ERR_BIDX_UNSUPPORTED_OPERATOR when range query is applied to an unbucketed encrypted field', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.GreaterThan,
				field: { email: 'test@corp.com' },
				active: true
			}

			await expect(
				rewriteEncryptedFilters(filter, {
					blindIndexFields: { email: keyring }
				})
			).rejects.toThrow('ERR_BIDX_UNSUPPORTED_OPERATOR')
		})
	})

	describe('4. Compound Conjunctions (AND, OR, NAND, NOR) & Mixed Queries', () => {
		it('seamlessly preserves compound tree structure combining plain and encrypted columns', async () => {
			const compoundFilter: IDataFilter = {
				operator: EDataFilterOperator.And,
				field: [
					{
						operator: EDataFilterOperator.Equal,
						field: { name: 'Alexander' },
						active: true
					},
					{
						operator: EDataFilterOperator.GreaterThan,
						field: { salary: 75000 },
						active: true
					},
					{
						operator: EDataFilterOperator.Equal,
						field: { role: 'Security Architect' },
						active: true
					}
				],
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(compoundFilter, {
				blindIndexFields: { name: keyring },
				rangeBuckets: { salary: { type: 'stepped', step: 25000, sensitivity: 'financial', allowSensitiveBucket: true } },
				knownBuckets: {
					salary: ['50000-74999', '75000-99999', '100000-124999']
				}
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.And,
				field: [
					{
						operator: EDataFilterOperator.In,
						field: { name_bidx: expect.any(Array) },
						active: true
					},
					{
						operator: EDataFilterOperator.In,
						field: { salary_bucket: ['75000-99999', '100000-124999'] },
						active: true
					},
					{
						operator: EDataFilterOperator.Equal,
						field: { role: 'Security Architect' }, // Unencrypted: untouched!
						active: true
					}
				],
				active: true
			})
		})

		it('expands multi-key standard filters into compound AND conjunctions', async () => {
			const multiKeyFilter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: {
					name: 'Elena',
					role: 'Principal Researcher'
				},
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(multiKeyFilter, {
				blindIndexFields: { name: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.And,
				field: [
					{
						operator: EDataFilterOperator.In,
						field: { name_bidx: expect.any(Array) },
						active: true
					},
					{
						operator: EDataFilterOperator.Equal,
						field: { role: 'Principal Researcher' },
						active: true
					}
				],
				active: true
			})
		})
	})

	describe('5. Client Provider Contract Synchronization with CAPIFlatServerDataProvider', () => {
		it('transparently decrypts paginated encrypted envelope rows on arrival via decryptPageRows()', async () => {
			const passphrase = 'test-server-encryption-key-passphrase'
			const cipher = new CWebCryptoEncryptionProvider(passphrase)

			// 1. Backend database records (stored as encrypted envelopes at rest)
			const encRecord1 = {
				id: 101,
				name: await cipher.encryptField('Elena Rostova', { recordId: 101, fieldName: 'name' }),
				salary: await cipher.encryptField(95000, { recordId: 101, fieldName: 'salary' }),
				role: 'Principal Architect',
				name_bidx: 'dummy-token-1',
				salary_bucket: '75000-99999'
			}
			const encRecord2 = {
				id: 102,
				name: await cipher.encryptField('Marcus Vance', { recordId: 102, fieldName: 'name' }),
				salary: await cipher.encryptField(120000, { recordId: 102, fieldName: 'salary' }),
				role: 'Lead Cryptographer',
				name_bidx: 'dummy-token-2',
				salary_bucket: '100000-124999'
			}

			// 2. Client-side server data provider configured with encryption
			const provider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: passphrase,
					fields: ['name', 'salary']
				}
			})

			// 3. Mock server endpoint that executes rewriteEncryptedFilters and returns page slice
			let receivedFilter: any = null
			provider.setPageDataHandler(async (_page, _size, filter) => {
				receivedFilter = filter
				// Server executes query against indexed columns and returns encrypted envelopes
				return {
					rows: [encRecord1, encRecord2],
					rowCount: 2
				}
			})

			// 4. Client sets standard unencrypted filter
			provider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { name: 'Elena Rostova' },
				active: true
			})

			await provider.loadPageData()

			// Check client sent standard high-level filter
			expect(receivedFilter).toMatchObject({
				operator: EDataFilterOperator.Equal,
				field: { name: 'Elena Rostova' }
			})

			// Provider automatically decrypted the received encrypted page rows on arrival!
			expect(provider.pageData.length).toBe(2)
			const row1: any = provider.pageData[0]
			expect(row1.name).toBe('Elena Rostova')
			expect(row1.salary).toBe(95000)
			expect(row1.role).toBe('Principal Architect')

			const row2: any = provider.pageData[1]
			expect(row2.name).toBe('Marcus Vance')
			expect(row2.salary).toBe(120000)
		})
	})
})
