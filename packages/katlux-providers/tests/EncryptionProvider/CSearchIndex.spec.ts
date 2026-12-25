import { describe, it, expect } from 'vitest'
import {
	CSearchIndex,
	normalizeIndexTerm,
	extractTrigrams
} from '#providers/EncryptionProvider/CSearchIndex'
import { EDataFilterOperator } from '#providers/types'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

describe('CSearchIndex Unit Tests (Blind Index & Bloom Trigram Search)', () => {
	const hmacSecret = 'blind-index-hmac-secret-key-32b!'

	it('normalizes terms deterministically (lowercased, trimmed, NFKC)', () => {
		expect(normalizeIndexTerm('  Alice  ')).toBe('alice')
		expect(normalizeIndexTerm('ÉLÉPHANT')).toBe('éléphant')
		expect(normalizeIndexTerm(null)).toBe('')
		expect(normalizeIndexTerm(undefined)).toBe('')
	})

	it('extracts trigrams correctly', () => {
		const tri = extractTrigrams('Hello')
		expect(tri).toEqual(['hel', 'ell', 'llo'])

		const shortTri = extractTrigrams('Hi')
		expect(shortTri).toEqual(['hi'])
	})

	it('produces identical deterministic HMAC tokens for identical plaintext inputs', async () => {
		const index = new CSearchIndex(hmacSecret, ['name'])
		const tok1 = await index.computeToken('Confidential Patient Name')
		const tok2 = await index.computeToken('  confidential patient name  ')
		expect(tok1).toBe(tok2)
		expect(typeof tok1).toBe('string')
		expect(tok1.length).toBe(64) // SHA-256 hex string
	})

	it('indexes row and evaluates exact match (==, !=)', async () => {
		const index = new CSearchIndex(hmacSecret, ['username', 'ssn'])
		const row = { id: 10, username: 'charlie_brown', ssn: '123-45-6789' }

		await index.indexRow(row)

		const match = await index.evaluateField(EDataFilterOperator.Equal, row, 'username', 'charlie_brown')
		expect(match).toBe(true)

		const mismatch = await index.evaluateField(EDataFilterOperator.Equal, row, 'username', 'snoopy')
		expect(mismatch).toBe(false)

		const notEqual = await index.evaluateField(EDataFilterOperator.NotEqual, row, 'username', 'snoopy')
		expect(notEqual).toBe(true)
	})

	it('evaluates substring search using trigram sets (In, NotIn)', async () => {
		const index = new CSearchIndex(hmacSecret, ['bio'])
		const row = { id: 1, bio: 'Quantum Computing Researcher at MIT' }

		await index.indexRow(row)

		const matchSub = await index.evaluateField(EDataFilterOperator.In, row, 'bio', 'Computing')
		expect(matchSub).toBe(true)

		const matchPartial = await index.evaluateField(EDataFilterOperator.In, row, 'bio', 'Searcher')
		expect(matchPartial).toBe(true)

		const noMatch = await index.evaluateField(EDataFilterOperator.In, row, 'bio', 'Astrophysics')
		expect(noMatch).toBe(false)
	})

	it('compiles synchronous filter evaluators for compound AND / OR queries', async () => {
		const index = new CSearchIndex(hmacSecret, ['department', 'clearance'])
		const rowA = { id: 1, department: 'Defense', clearance: 'TopSecret' }
		const rowB = { id: 2, department: 'Defense', clearance: 'Confidential' }
		const rowC = { id: 3, department: 'Logistics', clearance: 'TopSecret' }

		await index.indexRows([rowA, rowB, rowC])

		// Compound filter: department == 'Defense' AND clearance == 'TopSecret'
		const filter = {
			operator: EDataFilterOperator.And,
			field: [
				{ operator: EDataFilterOperator.Equal, field: { department: 'Defense' }, active: true },
				{ operator: EDataFilterOperator.Equal, field: { clearance: 'TopSecret' }, active: true }
			],
			active: true
		}

		const evaluator = await index.createFilterEvaluator(filter as any)
		expect(evaluator).not.toBeNull()

		expect(evaluator!(rowA)).toBe(true)
		expect(evaluator!(rowB)).toBe(false)
		expect(evaluator!(rowC)).toBe(false)

		// Compound filter: department == 'Logistics' OR clearance == 'Confidential'
		const orFilter = {
			operator: EDataFilterOperator.Or,
			field: [
				{ operator: EDataFilterOperator.Equal, field: { department: 'Logistics' }, active: true },
				{ operator: EDataFilterOperator.Equal, field: { clearance: 'Confidential' }, active: true }
			],
			active: true
		}

		const orEvaluator = await index.createFilterEvaluator(orFilter as any)
		expect(orEvaluator).not.toBeNull()

		expect(orEvaluator!(rowA)).toBe(false)
		expect(orEvaluator!(rowB)).toBe(true)
		expect(orEvaluator!(rowC)).toBe(true)
	})

	it('supports dynamic asynchronous function key providers (ARCH-2)', async () => {
		const dynamicKeyFn = async () => 'async-retrieved-hmac-key-material!'
		const index = new CSearchIndex(dynamicKeyFn, ['username'])
		const row = { id: 1, username: 'cyber_operative' }

		await index.indexRow(row)

		const match = await index.evaluateField(EDataFilterOperator.Equal, row, 'username', 'cyber_operative')
		expect(match).toBe(true)

		const mismatch = await index.evaluateField(EDataFilterOperator.Equal, row, 'username', 'other_user')
		expect(mismatch).toBe(false)
	})

	it('handles indexRows without crashing when row indexing succeeds (MINOR-3)', async () => {
		const index = new CSearchIndex(hmacSecret, ['name'])
		const rows = [{ id: 1, name: 'Valid User' }, null, { id: 2, name: 'Another User' }]
		await expect(index.indexRows(rows as any)).resolves.not.toThrow()
	})

	it('evaluates fields when fields whitelist is empty (all fields indexed by default)', async () => {
		const index = new CSearchIndex(hmacSecret, [])
		const row = { id: 100, tag: 'secure_enclave', category: 'crypto' }

		await index.indexRow(row)

		const filter = {
			operator: EDataFilterOperator.Equal,
			field: { tag: 'secure_enclave' },
			active: true
		}
		const evaluator = await index.createFilterEvaluator(filter as any)
		expect(evaluator).not.toBeNull()
		expect(evaluator!(row)).toBe(true)

		const filterMismatch = {
			operator: EDataFilterOperator.Equal,
			field: { tag: 'open_enclave' },
			active: true
		}
		const evaluatorMismatch = await index.createFilterEvaluator(filterMismatch as any)
		expect(evaluatorMismatch!(row)).toBe(false)
	})

	describe('Hybrid Filter Evaluation (BUG-031)', () => {
		it('evaluates mixed compound filters { and: [{ encryptedField: "val" }, { plainField: "expected" }] } strictly excluding non-matching unindexed rows', async () => {
			const index = new CSearchIndex(hmacSecret, ['encryptedField'])
			const rowMatch = { id: 1, encryptedField: 'val', plainField: 'expected' }
			const rowWrongPlain = { id: 2, encryptedField: 'val', plainField: 'unexpected' }
			const rowWrongEncrypted = { id: 3, encryptedField: 'other', plainField: 'expected' }
			const rowWrongBoth = { id: 4, encryptedField: 'other', plainField: 'unexpected' }

			await index.indexRow(rowMatch)
			await index.indexRow(rowWrongPlain)
			await index.indexRow(rowWrongEncrypted)
			await index.indexRow(rowWrongBoth)

			const filter = {
				and: [
					{ encryptedField: 'val' },
					{ plainField: 'expected' }
				]
			}

			const evaluator = await index.createFilterEvaluator(filter as any)
			expect(evaluator).not.toBeNull()

			// Candidate rows matching encrypted blind index MUST also strictly match in-memory plainField
			expect(evaluator!(rowMatch)).toBe(true)
			expect(evaluator!(rowWrongPlain)).toBe(false)
			expect(evaluator!(rowWrongEncrypted)).toBe(false)
			expect(evaluator!(rowWrongBoth)).toBe(false)
		})

		it('evaluates standard IDataFilter compound filters with mixed indexed and unindexed conditions', async () => {
			const index = new CSearchIndex(hmacSecret, ['encryptedField'])
			const rowMatch = { id: 1, encryptedField: 'val', plainField: 'expected' }
			const rowWrongPlain = { id: 2, encryptedField: 'val', plainField: 'unexpected' }

			await index.indexRow(rowMatch)
			await index.indexRow(rowWrongPlain)

			const standardFilter = {
				operator: EDataFilterOperator.And,
				field: [
					{ operator: EDataFilterOperator.Equal, field: { encryptedField: 'val' }, active: true },
					{ operator: EDataFilterOperator.Equal, field: { plainField: 'expected' }, active: true }
				],
				active: true
			}

			const evaluator = await index.createFilterEvaluator(standardFilter as any)
			expect(evaluator).not.toBeNull()

			expect(evaluator!(rowMatch)).toBe(true)
			expect(evaluator!(rowWrongPlain)).toBe(false)
		})

		it('never treats an unhandled filter branch or null evaluator as a match-all inside AND conjunction', async () => {
			const index = new CSearchIndex(hmacSecret, ['encryptedField'])
			const row = { id: 1, encryptedField: 'val', plainField: 'expected' }
			await index.indexRow(row)

			// Subfilter with empty or unhandled object
			const filterWithUnhandled = {
				operator: EDataFilterOperator.And,
				field: [
					{ operator: EDataFilterOperator.Equal, field: { encryptedField: 'val' }, active: true },
					{ operator: 'unsupported_unknown_op' as any, field: null as any, active: true }
				],
				active: true
			}

			const evaluator = await index.createFilterEvaluator(filterWithUnhandled as any)
			// Evaluator must either be null or strictly reject row (never match-all)
			if (evaluator) {
				expect(evaluator(row)).toBe(false)
			}
		})

		it('supports mixed OR compound filters across indexed and unindexed fields', async () => {
			const index = new CSearchIndex(hmacSecret, ['encryptedField'])
			const rowMatchBoth = { id: 1, encryptedField: 'val', plainField: 'expected' }
			const rowMatchEncOnly = { id: 2, encryptedField: 'val', plainField: 'other' }
			const rowMatchPlainOnly = { id: 3, encryptedField: 'other', plainField: 'expected' }
			const rowMatchNeither = { id: 4, encryptedField: 'other', plainField: 'other' }

			await index.indexRow(rowMatchBoth)
			await index.indexRow(rowMatchEncOnly)
			await index.indexRow(rowMatchPlainOnly)
			await index.indexRow(rowMatchNeither)

			const orFilter = {
				or: [
					{ encryptedField: 'val' },
					{ plainField: 'expected' }
				]
			}

			const evaluator = await index.createFilterEvaluator(orFilter as any)
			expect(evaluator).not.toBeNull()

			expect(evaluator!(rowMatchBoth)).toBe(true)
			expect(evaluator!(rowMatchEncOnly)).toBe(true)
			expect(evaluator!(rowMatchPlainOnly)).toBe(true)
			expect(evaluator!(rowMatchNeither)).toBe(false)
		})

		it('evaluates comparison operators on unindexed fields alongside encrypted blind index fields', async () => {
			const index = new CSearchIndex(hmacSecret, ['encryptedField'])
			const rowAdult = { id: 1, encryptedField: 'val', age: 25 }
			const rowMinor = { id: 2, encryptedField: 'val', age: 17 }

			await index.indexRow(rowAdult)
			await index.indexRow(rowMinor)

			const hybridFilter = {
				operator: EDataFilterOperator.And,
				field: [
					{ operator: EDataFilterOperator.Equal, field: { encryptedField: 'val' }, active: true },
					{ operator: EDataFilterOperator.GreaterThanOrEqual, field: { age: 18 }, active: true }
				],
				active: true
			}

			const evaluator = await index.createFilterEvaluator(hybridFilter as any)
			expect(evaluator).not.toBeNull()

			expect(evaluator!(rowAdult)).toBe(true)
			expect(evaluator!(rowMinor)).toBe(false)
		})
	})

	describe('Trigram False-Positive Rejection & Short-Query Handling (BUG-032)', () => {
		it('rejects false-positive candidates with non-contiguous trigram matches like "abcxyzbcd" when querying "abcd"', async () => {
			const index = new CSearchIndex(hmacSecret, ['text'])
			// "abcxyzbcd" contains "abc" and "bcd" (non-contiguous), which previously caused false positives
			const falsePositiveRow = { id: 1, text: 'abcxyzbcd' }
			const truePositiveRow = { id: 2, text: '123abcd456' }

			await index.indexRow(falsePositiveRow)
			await index.indexRow(truePositiveRow)

			const filter = {
				operator: EDataFilterOperator.In,
				field: { text: 'abcd' },
				active: true
			}

			const evaluator = await index.createFilterEvaluator(filter as any)
			expect(evaluator).not.toBeNull()

			// True positive row MUST match
			expect(evaluator!(truePositiveRow)).toBe(true)
			// False positive candidate MUST be rejected by secondary plaintext verification
			expect(evaluator!(falsePositiveRow)).toBe(false)

			// evaluateField method must also reject the false positive
			const matchTrue = await index.evaluateField(EDataFilterOperator.In, truePositiveRow, 'text', 'abcd')
			expect(matchTrue).toBe(true)

			const matchFalse = await index.evaluateField(EDataFilterOperator.In, falsePositiveRow, 'text', 'abcd')
			expect(matchFalse).toBe(false)
		})

		it('supports short queries (< 3 characters) without false negatives via post-decryption fallback', async () => {
			const index = new CSearchIndex(hmacSecret, ['name'])
			const alice = { id: 1, name: 'Alice' }
			const bob = { id: 2, name: 'Bob' }

			await index.indexRow(alice)
			await index.indexRow(bob)

			// 2-character query "al"
			const filterShort = {
				operator: EDataFilterOperator.In,
				field: { name: 'al' },
				active: true
			}
			const evaluatorShort = await index.createFilterEvaluator(filterShort as any)
			expect(evaluatorShort).not.toBeNull()
			expect(evaluatorShort!(alice)).toBe(true)
			expect(evaluatorShort!(bob)).toBe(false)

			// 1-character query "a"
			const filterSingle = {
				operator: EDataFilterOperator.In,
				field: { name: 'a' },
				active: true
			}
			const evaluatorSingle = await index.createFilterEvaluator(filterSingle as any)
			expect(evaluatorSingle).not.toBeNull()
			expect(evaluatorSingle!(alice)).toBe(true)
			expect(evaluatorSingle!(bob)).toBe(false)

			// evaluateField with short queries
			expect(await index.evaluateField(EDataFilterOperator.In, alice, 'name', 'al')).toBe(true)
			expect(await index.evaluateField(EDataFilterOperator.In, bob, 'name', 'al')).toBe(false)
			expect(await index.evaluateField(EDataFilterOperator.In, alice, 'name', 'a')).toBe(true)
			expect(await index.evaluateField(EDataFilterOperator.In, bob, 'name', 'a')).toBe(false)
		})

		it('exposes and configures minSearchLength property with default value of 3', () => {
			const defaultIndex = new CSearchIndex(hmacSecret, ['field'])
			expect(defaultIndex.minSearchLength).toBe(3)

			const customIndex = new CSearchIndex(hmacSecret, ['field'], { minSearchLength: 4 })
			expect(customIndex.minSearchLength).toBe(4)
		})

		it('verifyDecryptedRows filters out false positive candidates post-decryption', () => {
			const index = new CSearchIndex(hmacSecret, ['text'])
			const candidates = [
				{ id: 1, text: 'abcxyzbcd' }, // False positive candidate
				{ id: 2, text: '123abcd456' }, // True positive match
				{ id: 3, text: 'other_text' }
			]

			const filter = {
				operator: EDataFilterOperator.In,
				field: { text: 'abcd' },
				active: true
			}

			const verified = index.verifyDecryptedRows(candidates, filter)
			expect(verified.length).toBe(1)
			expect(verified[0].id).toBe(2)
			expect(verified[0].text).toBe('123abcd456')
		})
	})

	describe('BUG-054: Blind Index HMAC Key Isolation, Passphrase KDF Hardening & Domain Separation', () => {
		const testKey = 'aes-master-key-32b-length-secure!'
		const testHmacSecret = 'blind-index-hmac-key-different-secret!'

		describe('1. Key Isolation Guard (ERR_BIDX_KEY_REUSE_FORBIDDEN)', () => {
			it('throws ERR_BIDX_KEY_REUSE_FORBIDDEN when identical key and hmacKey are passed to AEncryptedClientProvider', () => {
				expect(() => {
					new CFlatClientDataProvider({
						idKey: 'id',
						encryption: {
							enabled: true,
							key: testKey,
							hmacKey: testKey,
							searchIndex: true,
							fields: ['name']
						}
					})
				}).toThrow(/ERR_BIDX_KEY_REUSE_FORBIDDEN/)
			})

			it('throws ERR_BIDX_KEY_REUSE_FORBIDDEN when setEncryption is called with identical key and hmacKey', () => {
				const provider = new CFlatClientDataProvider({ idKey: 'id' })
				expect(() => {
					provider.setEncryption({
						enabled: true,
						key: testKey,
						hmacKey: testKey,
						searchIndex: true,
						fields: ['name']
					})
				}).toThrow(/ERR_BIDX_KEY_REUSE_FORBIDDEN/)
			})

			it('throws ERR_BIDX_KEY_REUSE_FORBIDDEN when identical key and hmacKey are passed to AEncryptionProvider constructor', () => {
				expect(() => {
					new CWebCryptoEncryptionProvider(testKey, { hmacKey: testKey })
				}).toThrow(/ERR_BIDX_KEY_REUSE_FORBIDDEN/)
			})

			it('throws ERR_BIDX_KEY_REUSE_FORBIDDEN when setHmacKey is called with data encryption key', () => {
				const cipher = new CWebCryptoEncryptionProvider(testKey)
				expect(() => {
					cipher.setHmacKey(testKey)
				}).toThrow(/ERR_BIDX_KEY_REUSE_FORBIDDEN/)
			})

			it('throws ERR_BIDX_KEY_REUSE_FORBIDDEN when computeBlindIndex receives data key directly', async () => {
				const cipher = new CWebCryptoEncryptionProvider(testKey)
				await expect(
					cipher.computeBlindIndex('term', testKey)
				).rejects.toThrow(/ERR_BIDX_KEY_REUSE_FORBIDDEN/)
			})
		})

		describe('2. Domain-Separated evaluateField (contains, like, NotIn)', () => {
			it('accurately evaluates contains, like, and NotIn with field domain separation', async () => {
				const index = new CSearchIndex(testHmacSecret, ['name', 'shipping_name'])
				const rowAlice = { id: 1, name: 'Alice', shipping_name: 'Bob' }
				const rowBob = { id: 2, name: 'Bob', shipping_name: 'Alice' }

				await index.indexRows([rowAlice, rowBob])

				// evaluateField('contains', row, 'name', 'ali')
				expect(await index.evaluateField('contains', rowAlice, 'name', 'ali')).toBe(true)
				expect(await index.evaluateField('contains', rowAlice, 'name', 'bob')).toBe(false)
				expect(await index.evaluateField('contains', rowBob, 'name', 'ali')).toBe(false)

				// evaluateField('like', row, 'name', 'lic')
				expect(await index.evaluateField('like', rowAlice, 'name', 'lic')).toBe(true)
				expect(await index.evaluateField('like', rowAlice, 'name', 'xyz')).toBe(false)

				// Cross-field domain separation: query 'ali' on shipping_name
				expect(await index.evaluateField('contains', rowAlice, 'shipping_name', 'ali')).toBe(false)
				expect(await index.evaluateField('contains', rowAlice, 'shipping_name', 'bob')).toBe(true)
				expect(await index.evaluateField('contains', rowBob, 'shipping_name', 'ali')).toBe(true)

				// evaluateField(EDataFilterOperator.NotIn, row, 'name', 'ali')
				// rowAlice contains 'ali', so NotIn is false
				expect(await index.evaluateField(EDataFilterOperator.NotIn, rowAlice, 'name', 'ali')).toBe(false)
				// rowBob does NOT contain 'ali', so NotIn is true
				expect(await index.evaluateField(EDataFilterOperator.NotIn, rowBob, 'name', 'ali')).toBe(true)
				// neither row contains 'xyz', so NotIn is true for both
				expect(await index.evaluateField(EDataFilterOperator.NotIn, rowAlice, 'name', 'xyz')).toBe(true)
				expect(await index.evaluateField(EDataFilterOperator.NotIn, rowBob, 'name', 'xyz')).toBe(true)
			})
		})

		describe('3. Token Collision Resistance & Legacy Unscoped Gating', () => {
			it('never collides a 3-character equality token and trigram token, or tokens across fields', async () => {
				const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(testHmacSecret)

				const eqToken = await CKeyManager.computeBlindIndex('nyc', hmacKey, { type: 'eq' })
				const triToken = await CKeyManager.computeBlindIndex('nyc', hmacKey, { type: 'tri' })
				expect(eqToken).not.toBe(triToken)

				const billingToken = await CKeyManager.computeBlindIndex('nyc', hmacKey, { field: 'billing_city', type: 'eq' })
				const shippingToken = await CKeyManager.computeBlindIndex('nyc', hmacKey, { field: 'shipping_city', type: 'eq' })
				expect(billingToken).not.toBe(shippingToken)
			})

			it('gates unscoped legacy token matching behind allowLegacyUnscopedTokens option', async () => {
				const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(testHmacSecret)
				// Manually simulate a legacy row indexed with unscoped token
				const legacyToken = await CKeyManager.computeBlindIndex('secret-value', hmacKey) // unscoped field

				const legacyRowEnc = {
					id: 99,
					tag: { __encrypted: true, ciphertext: 'mock', iv: 'mock' },
					tag_bidx: legacyToken
				}

				// Strict index: allowLegacyUnscopedTokens = false (default)
				const strictIndex = new CSearchIndex(testHmacSecret, ['tag'], {
					allowLegacyUnscopedTokens: false,
					allowUntaggedLegacyTokens: true
				})
				await strictIndex.indexRow(legacyRowEnc)
				// Evaluating field 'tag' with strict index should NOT match unscoped token
				expect(await strictIndex.evaluateField(EDataFilterOperator.Equal, legacyRowEnc, 'tag', 'secret-value')).toBe(false)

				// Opt-in index: allowLegacyUnscopedTokens = true
				const optInIndex = new CSearchIndex(testHmacSecret, ['tag'], {
					allowLegacyUnscopedTokens: true,
					allowUntaggedLegacyTokens: true
				})
				await optInIndex.indexRow(legacyRowEnc)
				expect(await optInIndex.evaluateField(EDataFilterOperator.Equal, legacyRowEnc, 'tag', 'secret-value')).toBe(true)
			})
		})
	})

	describe('BUG-055: requiresPostVerification & Decrypted Row Resolution', () => {
		const hmacSecret = 'test-hmac-secret-for-bug055-verification'

		it('requiresPostVerification returns true for substring, short query, and range bucket queries', () => {
			const index = new CSearchIndex(hmacSecret, ['name', 'salary'], {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, min: 0, sensitivity: 'financial', allowSensitiveBucket: true }
				}
			})

			// Contains query
			expect(index.requiresPostVerification({
				field: { name: 'alice' },
				operator: EDataFilterOperator.Contains,
				active: true
			})).toBe(true)

			// Short query (< minSearchLength = 3)
			expect(index.requiresPostVerification({
				field: { name: 'al' },
				operator: EDataFilterOperator.In,
				active: true
			})).toBe(true)

			// Range bucket query
			expect(index.requiresPostVerification({
				field: { salary: 50000 },
				operator: EDataFilterOperator.GreaterThanOrEqual,
				active: true
			})).toBe(true)

			// Exact equality query on indexed field does NOT require post verification
			expect(index.requiresPostVerification({
				field: { name: 'exact-name' },
				operator: EDataFilterOperator.Equal,
				active: true
			})).toBe(false)

			// Discrete array In query does NOT require post verification
			expect(index.requiresPostVerification({
				field: { name: ['exact1', 'exact2'] },
				operator: EDataFilterOperator.In,
				active: true
			})).toBe(false)

			// Inactive filter returns false
			expect(index.requiresPostVerification({
				field: { name: 'al' },
				operator: EDataFilterOperator.Contains,
				active: false
			})).toBe(false)

			// Compound AND filter with one verification-requiring child returns true
			expect(index.requiresPostVerification({
				operator: EDataFilterOperator.And,
				field: [
					{ field: { name: 'exact-name' }, operator: EDataFilterOperator.Equal, active: true },
					{ field: { name: 'al' }, operator: EDataFilterOperator.Contains, active: true }
				],
				active: true
			})).toBe(true)
		})

		it('hasDecryptedRowResolver detects registered resolver', () => {
			const index = new CSearchIndex(hmacSecret, ['name'])
			expect(index.hasDecryptedRowResolver()).toBe(false)

			index.setDecryptedRowResolver(row => row)
			expect(index.hasDecryptedRowResolver()).toBe(true)

			index.setDecryptedRowResolver(undefined)
			expect(index.hasDecryptedRowResolver()).toBe(false)
		})

		it('verifyDecryptedRow supports tree node objects with nested data', () => {
			const index = new CSearchIndex(hmacSecret, ['title'])
			const treeNode = {
				id: 'node-1',
				parentId: null,
				depth: 0,
				hasChildren: false,
				isExpanded: false,
				data: { title: 'Decrypted Tree Node' }
			}

			expect(index.verifyDecryptedRow(treeNode, {
				field: { title: 'Tree' },
				operator: EDataFilterOperator.Contains,
				active: true
			})).toBe(true)

			expect(index.verifyDecryptedRow(treeNode, {
				field: { title: 'Missing' },
				operator: EDataFilterOperator.Contains,
				active: true
			})).toBe(false)
		})
	})

	describe('TASK-082: Parametric PBKDF2 kdfIterations', () => {
		it('forwards custom kdfIterations (e.g. 100_000 vs default 310_000) and computes distinct deterministic tokens', async () => {
			const indexDefault = new CSearchIndex(hmacSecret, ['email'])
			const index100k = new CSearchIndex(hmacSecret, ['email'], { kdfIterations: 100_000 })
			const index100kPeer = new CSearchIndex(hmacSecret, ['email'], { kdfIterations: 100_000 })

			const tokDefault = await indexDefault.computeToken('alice@example.com', 'email')
			const tok100k = await index100k.computeToken('alice@example.com', 'email')
			const tok100kPeer = await index100kPeer.computeToken('alice@example.com', 'email')

			expect(tok100k).toBe(tok100kPeer)
			expect(tok100k).not.toBe(tokDefault)

			const row = { id: 1, email: 'alice@example.com' }
			await index100k.indexRow(row)
			expect(await index100k.evaluateField(EDataFilterOperator.Equal, row, 'email', 'alice@example.com')).toBe(true)
			expect(await index100k.evaluateField(EDataFilterOperator.Equal, row, 'email', 'bob@example.com')).toBe(false)
		})
	})

	describe('TASK-088: _getRowFieldValue never returns raw encrypted envelopes', () => {
		it('returns undefined instead of raw __encrypted envelope when _decryptedRowResolver returns undefined or no resolver is set', () => {
			const index = new CSearchIndex(hmacSecret, ['secret'])
			const envelope = { __encrypted: true, iv: 'abc', data: 'xyz' }
			const row = { id: 1, secret: envelope, plain: 'hello' }
			const nestedRow = { id: 2, data: { secret: envelope, plain: 'world' } }

			// Without resolver
			expect((index as any)._getRowFieldValue(row, 'secret')).toBeUndefined()
			expect((index as any)._getRowFieldValue(row, 'plain')).toBe('hello')
			expect((index as any)._getRowFieldValue(nestedRow, 'secret')).toBeUndefined()
			expect((index as any)._getRowFieldValue(nestedRow, 'plain')).toBe('world')

			// With resolver returning undefined
			index.setDecryptedRowResolver(() => undefined)
			expect((index as any)._getRowFieldValue(row, 'secret')).toBeUndefined()
			expect((index as any)._getRowFieldValue(nestedRow, 'secret')).toBeUndefined()

			// With resolver returning decrypted value
			index.setDecryptedRowResolver((r: any) => (r === row || r === nestedRow.data ? { secret: 'decrypted-val' } : undefined))
			expect((index as any)._getRowFieldValue(row, 'secret')).toBe('decrypted-val')
			expect((index as any)._getRowFieldValue(nestedRow, 'secret')).toBe('decrypted-val')
		})
	})
})
