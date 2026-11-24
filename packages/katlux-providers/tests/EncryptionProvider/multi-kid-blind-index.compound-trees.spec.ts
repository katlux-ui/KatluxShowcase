import { describe, it, expect, beforeEach } from 'vitest'
import { rewriteEncryptedFilters } from '../../services/EncryptionProvider/index'
import type { IBlindIndexKeyring, IDataFilter } from '../../services/types'
import { EDataFilterOperator } from '../../services/types'
import { createHmacKey, createRotatedKeyring } from '../../services/EncryptionProvider/multi-kid-blind-index.fixtures'

describe('Multi-KID Blind Index Search — Compound Trees & Shorthand Filters', () => {
	let keyring: IBlindIndexKeyring

	beforeEach(async () => {
		const keyV1 = await createHmacKey('hmac-secret-v1')
		const keyV2 = await createHmacKey('hmac-secret-v2')
		keyring = createRotatedKeyring(keyV1, keyV2)
	})

	// ── 5. Compound Tree Preservation (No ORM / No Flattening) ───────────────
	describe('Compound Tree Preservation (No ORM / No Flattening)', () => {
		it('preserves OR compound filters without flattening into AND', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.Or,
				field: [
					{
						operator: EDataFilterOperator.Equal,
						field: { email: 'alice@example.com' },
						active: true
					},
					{
						operator: EDataFilterOperator.Equal,
						field: { email: 'bob@example.com' },
						active: true
					}
				],
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.Or,
				active: true
			})
			const children = (rewritten.filters as IDataFilter).field as IDataFilter[]
			expect(children).toHaveLength(2)
			expect(children[0]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			expect((children[0].field as any).email_bidx).toHaveLength(2)
			expect(children[1]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			expect((children[1].field as any).email_bidx).toHaveLength(2)
			expect(rewritten.totalCandidateTokens).toBe(4)
		})

		it('preserves nested AND + OR structures and keeps unencrypted leaves in place', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.And,
				field: [
					{
						operator: EDataFilterOperator.Equal,
						field: { department: 'Engineering' },
						active: true
					},
					{
						operator: EDataFilterOperator.Or,
						field: [
							{
								operator: EDataFilterOperator.Equal,
								field: { email: 'alice@example.com' },
								active: true
							},
							{
								operator: EDataFilterOperator.Equal,
								field: { email: 'bob@example.com' },
								active: true
							}
						],
						active: true
					}
				],
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.And,
				active: true
			})
			const andChildren = (rewritten.filters as IDataFilter).field as IDataFilter[]
			expect(andChildren).toHaveLength(2)
			// Unencrypted field untouched
			expect(andChildren[0]).toEqual({
				operator: EDataFilterOperator.Equal,
				field: { department: 'Engineering' },
				active: true
			})
			// OR branch preserved
			expect(andChildren[1]).toMatchObject({
				operator: EDataFilterOperator.Or,
				active: true
			})
			const orChildren = andChildren[1].field as IDataFilter[]
			expect(orChildren).toHaveLength(2)
			expect(orChildren[0]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			expect(orChildren[1]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
		})

		it('preserves NAND and NOR compound filters without inverting operators', async () => {
			const filterNor: IDataFilter = {
				operator: EDataFilterOperator.Nor,
				field: [
					{
						operator: EDataFilterOperator.Equal,
						field: { email: 'alice@example.com' },
						active: true
					},
					{
						operator: EDataFilterOperator.Equal,
						field: { email: 'bob@example.com' },
						active: true
					}
				],
				active: true
			}

			const rewrittenNor = await rewriteEncryptedFilters(filterNor, {
				blindIndexFields: { email: keyring }
			})

			expect(rewrittenNor.filters).toMatchObject({
				operator: EDataFilterOperator.Nor,
				active: true
			})
			const norChildren = (rewrittenNor.filters as IDataFilter).field as IDataFilter[]
			expect(norChildren).toHaveLength(2)
			expect(norChildren[0]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			expect(norChildren[1]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})

			const filterNand: IDataFilter = {
				operator: EDataFilterOperator.Nand,
				field: [
					{
						operator: EDataFilterOperator.Equal,
						field: { email: 'alice@example.com' },
						active: true
					}
				],
				active: true
			}

			const rewrittenNand = await rewriteEncryptedFilters(filterNand, {
				blindIndexFields: { email: keyring }
			})

			expect(rewrittenNand.filters).toMatchObject({
				operator: EDataFilterOperator.Nand,
				active: true
			})
			const nandChildren = (rewrittenNand.filters as IDataFilter).field as IDataFilter[]
			expect(nandChildren[0]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
		})

		it('preserves dictionary-mapped compound filters', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.Or,
				field: {
					cond1: {
						operator: EDataFilterOperator.Equal,
						field: { email: 'alice@example.com' },
						active: true
					},
					cond2: {
						operator: EDataFilterOperator.Equal,
						field: { department: 'Finance' },
						active: true
					}
				} as any,
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.Or,
				active: true
			})
			const fieldObj = (rewritten.filters as IDataFilter).field as Record<string, IDataFilter>
			expect(fieldObj.cond1).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			expect(fieldObj.cond2).toEqual({
				operator: EDataFilterOperator.Equal,
				field: { department: 'Finance' },
				active: true
			})
		})

		// ── BUG-048: Shorthand Compound and Key-Value Leaf Operator Tests ──
		it('rewrites shorthand compound filters { or: [...] } with shorthand leaves without leaking plaintext', async () => {
			const filter = {
				or: [
					{ email: 'alice@example.com' },
					{ email: 'bob@example.com' }
				]
			} as any

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.Or,
				active: true
			})
			const children = (rewritten.filters as IDataFilter).field as IDataFilter[]
			expect(children).toHaveLength(2)
			expect(children[0]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			expect(children[1]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})

			// Ensure zero plaintext terms exist in the returned AST
			const serialized = JSON.stringify(rewritten.filters)
			expect(serialized).not.toContain('alice@example.com')
			expect(serialized).not.toContain('bob@example.com')
			expect((rewritten.filters as any).or).toHaveLength(2)
		})

		it('rewrites shorthand compound filters { and: [...] }, { nor: [...] }, and { nand: [...] }', async () => {
			const filterAnd = { and: [{ email: 'alice@example.com' }] } as any
			const filterNor = { nor: [{ email: 'alice@example.com' }, { email: 'bob@example.com' }] } as any
			const filterNand = { nand: [{ email: 'alice@example.com' }] } as any

			const rewrittenAnd = await rewriteEncryptedFilters(filterAnd, { blindIndexFields: { email: keyring } })
			expect(rewrittenAnd.filters).toMatchObject({
				operator: EDataFilterOperator.And,
				active: true
			})
			expect(JSON.stringify(rewrittenAnd.filters)).not.toContain('alice@example.com')

			const rewrittenNor = await rewriteEncryptedFilters(filterNor, { blindIndexFields: { email: keyring } })
			expect(rewrittenNor.filters).toMatchObject({
				operator: EDataFilterOperator.Nor,
				active: true
			})
			expect(JSON.stringify(rewrittenNor.filters)).not.toContain('alice@example.com')
			expect(JSON.stringify(rewrittenNor.filters)).not.toContain('bob@example.com')

			const rewrittenNand = await rewriteEncryptedFilters(filterNand, { blindIndexFields: { email: keyring } })
			expect(rewrittenNand.filters).toMatchObject({
				operator: EDataFilterOperator.Nand,
				active: true
			})
			expect(JSON.stringify(rewrittenNand.filters)).not.toContain('alice@example.com')
		})

		it('rewrites key-value criteria under compound operator ({ operator: "or", field: { email, department } })', async () => {
			const filter = {
				operator: EDataFilterOperator.Or,
				field: {
					email: 'alice@example.com',
					department: 'Engineering'
				},
				active: true
			} as any

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.Or,
				active: true
			})
			const leaves = (rewritten.filters as IDataFilter).field as IDataFilter[]
			expect(leaves).toHaveLength(2)

			// email should be rewritten using Equal -> In over blind-index tokens
			expect(leaves[0]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				},
				active: true
			})
			expect((leaves[0].field as any).email_bidx).toHaveLength(2)

			// department should be unencrypted Equal
			expect(leaves[1]).toEqual({
				operator: EDataFilterOperator.Equal,
				field: { department: 'Engineering' },
				active: true
			})

			// Plaintext email must not remain in the AST
			expect(JSON.stringify(rewritten.filters)).not.toContain('alice@example.com')
		})

		it('rewrites shorthand compound filter with key-value criteria map ({ or: { email, department } })', async () => {
			const filter = {
				or: {
					email: 'alice@example.com',
					department: 'Engineering'
				}
			} as any

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.Or,
				active: true
			})
			const leaves = (rewritten.filters as IDataFilter).field as IDataFilter[]
			expect(leaves).toHaveLength(2)
			expect(leaves[0]).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				}
			})
			expect(leaves[1]).toEqual({
				operator: EDataFilterOperator.Equal,
				field: { department: 'Engineering' },
				active: true
			})
			expect(JSON.stringify(rewritten.filters)).not.toContain('alice@example.com')
		})

		it('rewrites direct root shorthand leaf object ({ email: "alice@example.com" })', async () => {
			const filter = {
				email: 'alice@example.com'
			} as any

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					email_bidx: expect.any(Array)
				},
				active: true
			})
			expect(JSON.stringify(rewritten.filters)).not.toContain('alice@example.com')
		})
	})
})

