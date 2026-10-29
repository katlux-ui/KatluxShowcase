import type { IDataFilter } from '../types'
import { EDataFilterOperator } from '../types'
import type {
	IBlindIndexFieldConfig,
	IBlindIndexKeyring,
	IEncryptedFilterRewriteOptions,
	IRewrittenEncryptedFilters
} from './types'
import { CKeyManager } from './CKeyManager'

function isCompoundOperator(op: any): boolean {
	return (
		op === EDataFilterOperator.And ||
		op === EDataFilterOperator.Or ||
		op === EDataFilterOperator.Nand ||
		op === EDataFilterOperator.Nor ||
		op === 'and' ||
		op === 'or' ||
		op === 'nand' ||
		op === 'nor'
	)
}

/**
 * Server query rewriter utility for encrypted and blind-indexed columns.
 *
 * Operates strictly as an IDataFilter AST transformation function (No ORM / No SQL generation).
 * Automatically expands high-level equality and negation filters on blind-indexed fields into
 * candidate tokens across multi-KID keyrings (active and search-only keys), returning an
 * updated IDataFilter tree that preserves the exact logical compound hierarchy (and, or, nand, nor).
 *
 * @param filters - Single IDataFilter or array of filters
 * @param options - Configuration mapping fields to blind index keyrings or column options
 */
export async function rewriteEncryptedFilters(
	filters: IDataFilter | IDataFilter[],
	options: IEncryptedFilterRewriteOptions
): Promise<IRewrittenEncryptedFilters> {
	if (!options || typeof options !== 'object') {
		throw new Error('[rewriteEncryptedFilters] options must be provided.')
	}

	const maxCandidateTokens = options.maxCandidateTokens ?? 500
	const rawFields = (options as any).fields
	const blindIndexFields: Record<string, IBlindIndexFieldConfig | IBlindIndexKeyring> = {
		...(options.blindIndexFields ?? {})
	}
	if (rawFields && typeof rawFields === 'object') {
		for (const [key, val] of Object.entries<any>(rawFields)) {
			if (val && (val.blindIndex || val.keyring) && !blindIndexFields[key]) {
				blindIndexFields[key] = val
			}
		}
	}

	const normalizeOpts = options.normalizeOptions ?? (options.locale || options.asciiFold ? { locale: options.locale, asciiFold: options.asciiFold } : undefined)
	let totalCandidatesCount = 0

	async function rewriteLeaf(
		fieldName: string,
		op: any,
		rawValue: any,
		active?: boolean
	): Promise<IDataFilter> {
		const config = blindIndexFields[fieldName]
		if (!config) {
			return {
				operator: op,
				field: { [fieldName]: rawValue },
				active: active !== false
			}
		}

		const keyring: IBlindIndexKeyring =
			typeof config === 'object' && 'keyring' in config
				? config.keyring
				: (config as IBlindIndexKeyring)

		const targetColumn =
			typeof config === 'object' && 'column' in config && config.column
				? config.column
				: `${fieldName}_bidx`

		const isEquality =
			op === EDataFilterOperator.Equal ||
			op === '==' ||
			op === EDataFilterOperator.In ||
			op === 'in'

		const isNegation =
			op === EDataFilterOperator.NotEqual ||
			op === '!=' ||
			op === EDataFilterOperator.NotIn ||
			op === 'nin' ||
			op === 'not in'

		if (!isEquality && !isNegation) {
			throw new Error(
				`[rewriteEncryptedFilters] ERR_BIDX_UNSUPPORTED_OPERATOR: Operator '${String(op)}' is not supported on blind index field '${fieldName}'. Blind indexes only support exact equality and set membership ('==', '!=', 'in', 'nin'). Plaintext fallback queries on blind-indexed columns are prohibited.`
			)
		}

		const rawValues: any[] = Array.isArray(rawValue) ? rawValue : [rawValue]
		const tokenCandidates: string[] = []
		const seen = new Set<string>()

		for (const val of rawValues) {
			const tokens = await CKeyManager.computeMultiBlindIndex(val, keyring, normalizeOpts)
			for (const t of tokens) {
				if (!seen.has(t)) {
					seen.add(t)
					tokenCandidates.push(t)
				}
			}
		}

		totalCandidatesCount += tokenCandidates.length
		if (totalCandidatesCount > maxCandidateTokens) {
			throw new Error(
				`[rewriteEncryptedFilters] ERR_BIDX_TOO_MANY_CANDIDATES: Total candidate tokens (${totalCandidatesCount}) exceeded maximum limit (${maxCandidateTokens}).`
			)
		}

		return {
			operator: isEquality ? EDataFilterOperator.In : EDataFilterOperator.NotIn,
			field: {
				[targetColumn]: tokenCandidates
			},
			active: active !== false
		}
	}

	async function rewriteFilterNode(item: any): Promise<any> {
		if (!item || typeof item !== 'object') {
			return item
		}

		if (Array.isArray(item)) {
			return Promise.all(item.map(child => rewriteFilterNode(child)))
		}

		const op = item.operator

		// ── Logical Compound Filter (and, or, nand, nor) ───────────────────────
		if (isCompoundOperator(op)) {
			if (Array.isArray(item.field)) {
				const rewrittenChildren = await Promise.all(
					item.field.map((child: any) => rewriteFilterNode(child))
				)
				return {
					...item,
					field: rewrittenChildren
				}
			}

			if (item.field && typeof item.field === 'object') {
				// Sub-filter dictionary: { f1: filterA, f2: filterB }
				const isSubFilterMap = Object.values(item.field).some(
					v => v && typeof v === 'object' && ('operator' in v || 'field' in v)
				)

				if (isSubFilterMap) {
					const rewrittenField: Record<string, any> = {}
					for (const [key, sub] of Object.entries(item.field)) {
						rewrittenField[key] = await rewriteFilterNode(sub)
					}
					return {
						...item,
						field: rewrittenField
					}
				}

				// Key-value pairs of criteria under a compound operator
				const rewrittenLeaves: any[] = []
				for (const [key, val] of Object.entries(item.field)) {
					const rewrittenLeaf = await rewriteLeaf(key, op, val, item.active)
					rewrittenLeaves.push(rewrittenLeaf)
				}
				return {
					...item,
					field: rewrittenLeaves
				}
			}

			return item
		}

		// ── Nested Filter Object: { operator: '==', field: { operator: ... } } ──
		if (item.field && typeof item.field === 'object' && 'operator' in item.field) {
			return {
				...item,
				field: await rewriteFilterNode(item.field)
			}
		}

		// ── Direct Field Descriptor: { field: 'email', operator: '==', value: ... }
		if (typeof item.field === 'string') {
			if (!blindIndexFields[item.field]) {
				// Unencrypted field: pass through unchanged
				return item
			}
			return rewriteLeaf(item.field, op, item.value, item.active)
		}

		// ── Standard Katlux Filter: { operator: '==', field: { email: ... } } ───
		if (item.field && typeof item.field === 'object') {
			const keys = Object.keys(item.field)
			if (keys.length === 1) {
				const key = keys[0]
				if (!blindIndexFields[key]) {
					// Unencrypted field: pass through unchanged
					return item
				}
				return rewriteLeaf(key, op, item.field[key], item.active)
			} else if (keys.length > 1) {
				const hasEncryptedKey = keys.some(k => Boolean(blindIndexFields[k]))
				if (!hasEncryptedKey) {
					// Unencrypted fields: pass through unchanged
					return item
				}
				// Expand multi-key fields into an AND compound filter
				const rewrittenChildren = await Promise.all(
					keys.map(k => rewriteLeaf(k, op, item.field[k], item.active))
				)
				return {
					operator: EDataFilterOperator.And,
					field: rewrittenChildren,
					active: item.active !== false
				}
			}
		}

		return item
	}

	const rewritten = Array.isArray(filters)
		? await Promise.all(filters.map(f => rewriteFilterNode(f)))
		: await rewriteFilterNode(filters)

	return {
		filters: rewritten,
		totalCandidateTokens: totalCandidatesCount
	}
}
