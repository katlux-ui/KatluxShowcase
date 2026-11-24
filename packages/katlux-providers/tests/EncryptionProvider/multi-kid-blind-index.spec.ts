import { describe, it, expect, beforeEach } from 'vitest'
import {
	CKeyManager,
	rewriteEncryptedFilters
} from '../../services/EncryptionProvider/index'
import type {
	IBlindIndexKeyring,
	IDataFilter
} from '../../services/types'
import { EDataFilterOperator } from '../../services/types'
import { createHmacKey, createRotatedKeyring } from '../../services/EncryptionProvider/multi-kid-blind-index.fixtures'

describe('Multi-KID Blind Index Search & Query Resolution (TASK-039)', () => {
	let keyV1: CryptoKey
	let keyV2: CryptoKey
	let keyV3: CryptoKey
	let keyRetired: CryptoKey

	beforeEach(async () => {
		keyV1 = await createHmacKey('hmac-secret-v1')
		keyV2 = await createHmacKey('hmac-secret-v2')
		keyV3 = await createHmacKey('hmac-secret-v3')
		keyRetired = await createHmacKey('hmac-secret-retired')
	})

	// ── 1. Keyring Validation (ERR_BIDX_KEYRING_INVALID) ────────────────────
	describe('Keyring Validation', () => {
		it('accepts a valid keyring with exactly one active key', () => {
			const keyring: IBlindIndexKeyring = {
				activeKid: 'v2',
				keys: {
					v1: { key: keyV1, status: 'search-only' },
					v2: { key: keyV2, status: 'active' },
					vOld: { key: keyRetired, status: 'retired' }
				}
			}
			expect(() => CKeyManager.validateBlindIndexKeyring(keyring)).not.toThrow()
		})

		it('throws ERR_BIDX_KEYRING_INVALID when keyring is missing or invalid structure', () => {
			expect(() => CKeyManager.validateBlindIndexKeyring(null as any)).toThrow('ERR_BIDX_KEYRING_INVALID')
			expect(() => CKeyManager.validateBlindIndexKeyring({} as any)).toThrow('ERR_BIDX_KEYRING_INVALID')
			expect(() => CKeyManager.validateBlindIndexKeyring({ activeKid: 'v1', keys: null as any })).toThrow('ERR_BIDX_KEYRING_INVALID')
		})

		it('throws ERR_BIDX_KEYRING_INVALID when activeKid is not found in keys', () => {
			const keyring: IBlindIndexKeyring = {
				activeKid: 'missing-key',
				keys: {
					v1: { key: keyV1, status: 'active' }
				}
			}
			expect(() => CKeyManager.validateBlindIndexKeyring(keyring)).toThrow('ERR_BIDX_KEYRING_INVALID')
		})

		it('throws ERR_BIDX_KEYRING_INVALID when zero keys are marked active', () => {
			const keyring: IBlindIndexKeyring = {
				activeKid: 'v1',
				keys: {
					v1: { key: keyV1, status: 'search-only' },
					v2: { key: keyV2, status: 'search-only' }
				}
			}
			expect(() => CKeyManager.validateBlindIndexKeyring(keyring)).toThrow('ERR_BIDX_KEYRING_INVALID: Keyring must have exactly one active key (found 0)')
		})

		it('throws ERR_BIDX_KEYRING_INVALID when multiple keys are marked active', () => {
			const keyring: IBlindIndexKeyring = {
				activeKid: 'v1',
				keys: {
					v1: { key: keyV1, status: 'active' },
					v2: { key: keyV2, status: 'active' }
				}
			}
			expect(() => CKeyManager.validateBlindIndexKeyring(keyring)).toThrow('ERR_BIDX_KEYRING_INVALID: Keyring must have exactly one active key (found 2)')
		})

		it('throws ERR_BIDX_KEYRING_INVALID when active key ID does not equal activeKid', () => {
			const keyring: IBlindIndexKeyring = {
				activeKid: 'v1',
				keys: {
					v1: { key: keyV1, status: 'search-only' },
					v2: { key: keyV2, status: 'active' }
				}
			}
			expect(() => CKeyManager.validateBlindIndexKeyring(keyring)).toThrow('ERR_BIDX_KEYRING_INVALID: Active key id "v2" does not match activeKid "v1"')
		})

		it('throws ERR_BIDX_KEYRING_INVALID when key algorithm is not HMAC', async () => {
			const aesKey = await crypto.subtle.generateKey(
				{ name: 'AES-GCM', length: 256 },
				true,
				['encrypt', 'decrypt']
			)
			const keyring: IBlindIndexKeyring = {
				activeKid: 'v1',
				keys: {
					v1: { key: aesKey, status: 'active' }
				}
			}
			expect(() => CKeyManager.validateBlindIndexKeyring(keyring)).toThrow('ERR_BIDX_KEYRING_INVALID: Key "v1" must be a valid HMAC CryptoKey')
		})
	})

	// ── 2. Token Generation (computeMultiBlindIndex & computeWriteBlindIndex) ─
	describe('Token Generation (computeMultiBlindIndex & computeWriteBlindIndex)', () => {
		it('returns exactly 3 distinct tokens (active first) for 1 active + 2 search-only + 1 retired', async () => {
			const keyring: IBlindIndexKeyring = {
				activeKid: 'v2',
				keys: {
					v1: { key: keyV1, status: 'search-only' },
					v2: { key: keyV2, status: 'active' },
					v3: { key: keyV3, status: 'search-only' },
					vRetired: { key: keyRetired, status: 'retired' }
				}
			}

			const tokens = await CKeyManager.computeMultiBlindIndex('alice@example.com', keyring)
			expect(tokens).toHaveLength(3)

			// First token must be produced by active key (v2)
			const activeExpected = await CKeyManager.computeBlindIndex('alice@example.com', keyV2)
			expect(tokens[0]).toBe(activeExpected)

			// Other tokens must be from v1 and v3 (retired key must NOT be present)
			const v1Expected = await CKeyManager.computeBlindIndex('alice@example.com', keyV1)
			const v3Expected = await CKeyManager.computeBlindIndex('alice@example.com', keyV3)
			const retiredExpected = await CKeyManager.computeBlindIndex('alice@example.com', keyRetired)

			expect(tokens).toContain(v1Expected)
			expect(tokens).toContain(v3Expected)
			expect(tokens).not.toContain(retiredExpected)
		})

		it('preserves normalization parity: computeMultiBlindIndex(v)[0] === computeBlindIndex(v, activeKey)', async () => {
			const keyring: IBlindIndexKeyring = {
				activeKid: 'v1',
				keys: {
					v1: { key: keyV1, status: 'active' },
					v2: { key: keyV2, status: 'search-only' }
				}
			}

			const inputs = [
				'  Alice@Example.COM  ',
				'café',
				'cafe\u0301', // Unicode decomposed 'e' + combining acute accent
				'Straße',
				' 123-45-6789 '
			]

			for (const input of inputs) {
				const multiTokens = await CKeyManager.computeMultiBlindIndex(input, keyring)
				const directActive = await CKeyManager.computeBlindIndex(input, keyV1)
				expect(multiTokens[0]).toBe(directActive)
			}
		})

		it('returns empty array [] for null, undefined, or whitespace-only inputs', async () => {
			const keyring: IBlindIndexKeyring = {
				activeKid: 'v1',
				keys: { v1: { key: keyV1, status: 'active' } }
			}

			expect(await CKeyManager.computeMultiBlindIndex(null, keyring)).toEqual([])
			expect(await CKeyManager.computeMultiBlindIndex(undefined, keyring)).toEqual([])
			expect(await CKeyManager.computeMultiBlindIndex('', keyring)).toEqual([])
			expect(await CKeyManager.computeMultiBlindIndex('    ', keyring)).toEqual([])
		})

		it('computeWriteBlindIndex uses active key only', async () => {
			const keyring = createRotatedKeyring(keyV1, keyV2)

			const writeToken = await CKeyManager.computeWriteBlindIndex('alice@example.com', keyring)
			const expectedV2 = await CKeyManager.computeBlindIndex('alice@example.com', keyV2)
			const expectedV1 = await CKeyManager.computeBlindIndex('alice@example.com', keyV1)

			expect(writeToken).toBe(expectedV2)
			expect(writeToken).not.toBe(expectedV1)
			expect(await CKeyManager.computeWriteBlindIndex(null, keyring)).toBe('')
			expect(await CKeyManager.computeWriteBlindIndex('   ', keyring)).toBe('')
		})
	})

	// ── 3. Search Continuity & Lifecycle Progression ─────────────────────────
	describe('Search Continuity & Lifecycle Transitions', () => {
		it('row indexed under v1 matches while v2 is active and v1 is search-only, stops matching after v1 is retired', async () => {
			// Write-time: Row was written when v1 was active
			const v1WriteToken = await CKeyManager.computeBlindIndex('confidential-term', keyV1)

			// Step 1: Key rotated to v2, v1 demoted to search-only
			const keyringRotating = createRotatedKeyring(keyV1, keyV2)

			const searchTokensDuringRotation = await CKeyManager.computeMultiBlindIndex('confidential-term', keyringRotating)
			// Row indexed under v1 is included in candidate tokens
			expect(searchTokensDuringRotation).toContain(v1WriteToken)

			// Step 2: Migration complete, v1 is retired
			const keyringRetired: IBlindIndexKeyring = {
				activeKid: 'v2',
				keys: {
					v1: { key: keyV1, status: 'retired' },
					v2: { key: keyV2, status: 'active' }
				}
			}

			const searchTokensAfterRetirement = await CKeyManager.computeMultiBlindIndex('confidential-term', keyringRetired)
			// Row indexed under old v1 token is no longer returned
			expect(searchTokensAfterRetirement).not.toContain(v1WriteToken)
		})
	})

	// ── 4. rewriteEncryptedFilters Integration ──────────────────────────────
	describe('rewriteEncryptedFilters Integration', () => {
		let keyring: IBlindIndexKeyring

		beforeEach(() => {
			keyring = createRotatedKeyring(keyV1, keyV2)
		})

		it('expands equality (==) on blind-indexed field to an "in" filter over candidate tokens', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: { email: 'alice@example.com' },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: {
					email: { keyring, column: 'email_bidx' }
				}
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				},
				active: true
			})
			expect(((rewritten.filters as IDataFilter).field as any).email_bidx).toHaveLength(2)
			expect(rewritten.totalCandidateTokens).toBe(2)
		})

		it('expands set membership (in) on blind-indexed field', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.In,
				field: { email: ['alice@example.com', 'bob@example.com'] },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			// 2 values * 2 keys = 4 candidate tokens
			expect(((rewritten.filters as IDataFilter).field as any).email_bidx).toHaveLength(4)
			expect(rewritten.totalCandidateTokens).toBe(4)
		})

		it('expands negation (!= and nin) to "nin" filter over all non-retired tokens', async () => {
			const filterNeq: IDataFilter = {
				operator: EDataFilterOperator.NotEqual,
				field: { email: 'charlie@example.com' },
				active: true
			}

			const rewrittenNeq = await rewriteEncryptedFilters(filterNeq, {
				blindIndexFields: { email: keyring }
			})

			expect(rewrittenNeq.filters).toMatchObject({
				operator: EDataFilterOperator.NotIn,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			expect(((rewrittenNeq.filters as IDataFilter).field as any).email_bidx).toHaveLength(2)

			const filterNin: IDataFilter = {
				operator: EDataFilterOperator.NotIn,
				field: { email: ['david@example.com', 'eve@example.com'] },
				active: true
			}

			const rewrittenNin = await rewriteEncryptedFilters(filterNin, {
				blindIndexFields: { email: keyring }
			})

			expect(rewrittenNin.filters).toMatchObject({
				operator: EDataFilterOperator.NotIn,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			expect(((rewrittenNin.filters as IDataFilter).field as any).email_bidx).toHaveLength(4)
		})

		it('passes through unencrypted fields unchanged in their tree positions', async () => {
			const filters: IDataFilter[] = [
				{
					operator: EDataFilterOperator.Equal,
					field: { department: 'Engineering' },
					active: true
				},
				{
					operator: EDataFilterOperator.Equal,
					field: { email: 'frank@example.com' },
					active: true
				}
			]

			const rewritten = await rewriteEncryptedFilters(filters, {
				blindIndexFields: { email: keyring }
			})

			expect(Array.isArray(rewritten.filters)).toBe(true)
			const res = rewritten.filters as IDataFilter[]
			expect(res).toHaveLength(2)
			expect(res[0]).toEqual({
				operator: EDataFilterOperator.Equal,
				field: { department: 'Engineering' },
				active: true
			})
			expect(res[1]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			expect((res[1].field as any).email_bidx).toHaveLength(2)
		})

		it('throws ERR_BIDX_TOO_MANY_CANDIDATES when total tokens exceed maxCandidateTokens', async () => {
			const values = Array.from({ length: 15 }, (_, i) => `user${i}@example.com`)
			const filter: IDataFilter = {
				operator: EDataFilterOperator.In,
				field: { email: values },
				active: true
			}

			// 15 values * 2 keys = 30 tokens > maxCandidateTokens (20)
			await expect(
				rewriteEncryptedFilters(filter, {
					blindIndexFields: { email: keyring },
					maxCandidateTokens: 20
				})
			).rejects.toThrow('ERR_BIDX_TOO_MANY_CANDIDATES')
		})

		it('throws ERR_BIDX_UNSUPPORTED_OPERATOR on unsupported operators for blind-indexed columns', async () => {
			const unsupportedOps = [
				EDataFilterOperator.GreaterThan,
				EDataFilterOperator.LessThan,
				EDataFilterOperator.GreaterThanOrEqual,
				EDataFilterOperator.LessThanOrEqual,
				'contains' as any,
				'like' as any,
				'startsWith' as any,
				'endsWith' as any
			]

			for (const op of unsupportedOps) {
				const filter: IDataFilter = {
					operator: op,
					field: { email: 'alice@example.com' },
					active: true
				}

				await expect(
					rewriteEncryptedFilters(filter, {
						blindIndexFields: { email: keyring }
					})
				).rejects.toThrow('ERR_BIDX_UNSUPPORTED_OPERATOR')
			}
		})

		it('allows unsupported operators on unencrypted fields without throwing', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.GreaterThan,
				field: { age: 25 },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring }
			})

			expect(rewritten.filters).toEqual({
				operator: EDataFilterOperator.GreaterThan,
				field: { age: 25 },
				active: true
			})
		})

		it('supports options.fields backward-compatible signature without falling back to raw', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: { email: 'alice@example.com' },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				fields: {
					email: {
						keyring,
						column: 'email_bidx'
					}
				}
			} as any)

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
		})
	})
})
