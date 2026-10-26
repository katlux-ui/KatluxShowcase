import type { IDataFilter } from '../types'
import { EDataFilterOperator } from '../types'
import type {
	IAbstractPersistenceClause,
	IBlindIndexFieldConfig,
	IBlindIndexKeyring,
	IEncryptedFilterRewriteOptions,
	IRenderedSqlClause,
	IRewrittenPersistenceQuery,
	TPersistenceDialect
} from './types'
import { CKeyManager } from './CKeyManager'

interface IUnpackedLeafFilter {
	field: string
	operator: string | EDataFilterOperator
	value: any
}

/**
 * Recursively unpacks nested compound or scalar IDataFilter structures into flat leaf descriptors.
 */
function unpackFilters(filter: IDataFilter | IDataFilter[]): IUnpackedLeafFilter[] {
	const results: IUnpackedLeafFilter[] = []

	const traverse = (item: any) => {
		if (!item) return

		if (Array.isArray(item)) {
			item.forEach(traverse)
			return
		}

		if (typeof item !== 'object') return
		if (item.active === false) return

		const op = item.operator

		// Handle logical compound filters (and, or, etc.)
		if (
			op === EDataFilterOperator.And ||
			op === EDataFilterOperator.Or ||
			op === EDataFilterOperator.Nand ||
			op === EDataFilterOperator.Nor ||
			op === 'and' ||
			op === 'or'
		) {
			if (Array.isArray(item.field)) {
				item.field.forEach(traverse)
			} else if (item.field && typeof item.field === 'object') {
				Object.values(item.field).forEach(traverse)
			}
			return
		}

		// Handle nested filter object: { operator: '==', field: { operator: ... } }
		if (item.field && typeof item.field === 'object' && 'operator' in item.field) {
			traverse(item.field)
			return
		}

		// Standard Katlux filter: { operator: '==', field: { email: 'alice@example.com' } }
		if (item.field && typeof item.field === 'object') {
			for (const key of Object.keys(item.field)) {
				results.push({
					field: key,
					operator: op,
					value: item.field[key]
				})
			}
			return
		}

		// Direct field descriptor: { field: 'email', operator: '==', value: 'alice@example.com' }
		if (typeof item.field === 'string') {
			results.push({
				field: item.field,
				operator: op,
				value: item.value
			})
		}
	}

	traverse(filtersList(filter))
	return results
}

function filtersList(filter: IDataFilter | IDataFilter[]): IDataFilter[] {
	return Array.isArray(filter) ? filter : [filter]
}

const SAFE_IDENTIFIER_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)*$/

function assertSafeIdentifier(identifier: string): void {
	if (!identifier || typeof identifier !== 'string' || !SAFE_IDENTIFIER_REGEX.test(identifier)) {
		throw new Error(
			`[rewriteEncryptedFilters] ERR_INVALID_COLUMN_IDENTIFIER: Invalid or unsafe column identifier '${identifier}'. Identifiers must be alphanumeric and cannot contain special characters or SQL operators.`
		)
	}
}

/**
 * Formats abstract persistence clauses into a dialect-specific SQL string with parameterized bindings.
 */
function formatClausesToSql(
	clauses: IAbstractPersistenceClause[],
	dialect: TPersistenceDialect = 'postgres',
	formatOptions?: { paramOffset?: number; maxParametersPerClause?: number }
): IRenderedSqlClause {
	const normDialect = dialect.toLowerCase() as TPersistenceDialect
	let paramIndex = formatOptions?.paramOffset ?? 1
	const maxParams =
		formatOptions?.maxParametersPerClause ??
		(normDialect === 'sqlite' ? 999 : 65535)

	const sqlParts: string[] = []
	const allParams: any[] = []

	for (const clause of clauses) {
		assertSafeIdentifier(clause.column)
		if (clause.op === 'in') {
			if (!clause.values || clause.values.length === 0) {
				sqlParts.push('1 = 0')
				continue
			}

			if (normDialect === 'postgres' || normDialect === 'postgresql') {
				// PostgreSQL native ANY array operator: col = ANY($1::text[])
				sqlParts.push(`${clause.column} = ANY($${paramIndex}::text[])`)
				allParams.push(clause.values)
				paramIndex++
			} else {
				// MySQL / SQLite standard IN (?, ...) with chunking guard
				if (clause.values.length <= maxParams) {
					const placeholders = clause.values.map(() => '?').join(', ')
					sqlParts.push(`${clause.column} IN (${placeholders})`)
					allParams.push(...clause.values)
					paramIndex += clause.values.length
				} else {
					const subClauses: string[] = []
					for (let i = 0; i < clause.values.length; i += maxParams) {
						const chunk = clause.values.slice(i, i + maxParams)
						const placeholders = chunk.map(() => '?').join(', ')
						subClauses.push(`${clause.column} IN (${placeholders})`)
						allParams.push(...chunk)
						paramIndex += chunk.length
					}
					sqlParts.push(`(${subClauses.join(' OR ')})`)
				}
			}
		} else if (clause.op === 'notIn') {
			if (!clause.values || clause.values.length === 0) {
				sqlParts.push('1 = 1')
				continue
			}

			if (normDialect === 'postgres' || normDialect === 'postgresql') {
				// PostgreSQL native != ALL($1::text[])
				sqlParts.push(`${clause.column} != ALL($${paramIndex}::text[])`)
				allParams.push(clause.values)
				paramIndex++
			} else {
				// MySQL / SQLite standard NOT IN (?, ...) with chunking guard
				if (clause.values.length <= maxParams) {
					const placeholders = clause.values.map(() => '?').join(', ')
					sqlParts.push(`${clause.column} NOT IN (${placeholders})`)
					allParams.push(...clause.values)
					paramIndex += clause.values.length
				} else {
					const subClauses: string[] = []
					for (let i = 0; i < clause.values.length; i += maxParams) {
						const chunk = clause.values.slice(i, i + maxParams)
						const placeholders = chunk.map(() => '?').join(', ')
						subClauses.push(`${clause.column} NOT IN (${placeholders})`)
						allParams.push(...chunk)
						paramIndex += chunk.length
					}
					sqlParts.push(`(${subClauses.join(' AND ')})`)
				}
			}
		} else if (clause.op === 'raw') {
			// Unencrypted field passthrough
			if (normDialect === 'postgres' || normDialect === 'postgresql') {
				sqlParts.push(`${clause.column} = $${paramIndex}`)
				allParams.push(clause.values[0])
				paramIndex++
			} else {
				sqlParts.push(`${clause.column} = ?`)
				allParams.push(clause.values[0])
				paramIndex++
			}
		}
	}

	return {
		sql: sqlParts.length > 0 ? sqlParts.join(' AND ') : '',
		params: allParams
	}
}

/**
 * Server query rewriter utility for encrypted and blind-indexed columns.
 *
 * Automatically expands high-level filters on blind-indexed fields into candidate tokens
 * across multi-KID keyrings (active and search-only keys), emitting abstract persistence
 * clauses that format cleanly into PostgreSQL (= ANY), MySQL and SQLite (IN (?, ...)).
 *
 * @param filters - Single IDataFilter or array of filters
 * @param options - Configuration mapping fields to blind index keyrings and dialect formatting
 */
export async function rewriteEncryptedFilters(
	filters: IDataFilter | IDataFilter[],
	options: IEncryptedFilterRewriteOptions
): Promise<IRewrittenPersistenceQuery> {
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
	const defaultDialect = options.dialect ?? 'postgres'

	const unpacked = unpackFilters(filters)
	const abstractClauses: IAbstractPersistenceClause[] = []
	let totalCandidatesCount = 0

	for (const leaf of unpacked) {
		const config = blindIndexFields[leaf.field]

		// Non-blind-indexed field: pass through as raw abstract clause
		if (!config) {
			abstractClauses.push({
				column: leaf.field,
				op: 'raw',
				values: Array.isArray(leaf.value) ? leaf.value : [leaf.value]
			})
			continue
		}

		const keyring: IBlindIndexKeyring =
			typeof config === 'object' && 'keyring' in config
				? config.keyring
				: (config as IBlindIndexKeyring)

		const targetColumn =
			typeof config === 'object' && 'column' in config && config.column
				? config.column
				: `${leaf.field}_bidx`

		const op = leaf.operator

		// ── Positive Equality / Set Inclusion: ==, in ──────────────────────────
		if (
			op === EDataFilterOperator.Equal ||
			op === '==' ||
			op === EDataFilterOperator.In ||
			op === 'in'
		) {
			const rawValues: any[] = Array.isArray(leaf.value) ? leaf.value : [leaf.value]
			const tokenCandidates: string[] = []
			const seen = new Set<string>()

			for (const val of rawValues) {
				const tokens = await CKeyManager.computeMultiBlindIndex(val, keyring)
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

			abstractClauses.push({
				column: targetColumn,
				op: 'in',
				values: tokenCandidates
			})
		}
		// ── Negative Equality / Exclusion: !=, nin, not in ──────────────────────
		else if (
			op === EDataFilterOperator.NotEqual ||
			op === '!=' ||
			op === EDataFilterOperator.NotIn ||
			op === 'nin' ||
			op === 'not in'
		) {
			const rawValues: any[] = Array.isArray(leaf.value) ? leaf.value : [leaf.value]
			const tokenCandidates: string[] = []
			const seen = new Set<string>()

			for (const val of rawValues) {
				const tokens = await CKeyManager.computeMultiBlindIndex(val, keyring)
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

			abstractClauses.push({
				column: targetColumn,
				op: 'notIn',
				values: tokenCandidates
			})
		} else {
			throw new Error(
				`[rewriteEncryptedFilters] ERR_BIDX_UNSUPPORTED_OPERATOR: Operator '${String(op)}' is not supported on blind index field '${leaf.field}'. Blind indexes only support exact equality and set membership ('==', '!=', 'in', 'nin'). Plaintext fallback queries on blind-indexed columns are prohibited.`
			)
		}
	}

	return {
		clauses: abstractClauses,
		totalCandidateTokens: totalCandidatesCount,
		format(dialect = defaultDialect, formatOpts) {
			return formatClausesToSql(abstractClauses, dialect, {
				paramOffset: formatOpts?.paramOffset ?? options.paramOffset,
				maxParametersPerClause:
					formatOpts?.maxParametersPerClause ?? options.maxParametersPerClause
			})
		}
	}
}
