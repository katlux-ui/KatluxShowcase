import {
	EDataFilterOperator,
	type IDataFilter,
	type IDataResult,
	type IDataSort,
	type TDataRow,
	CServerSessionCache,
	useFilterLogic,
	useSortLogic
} from '@katlux/providers'
import { defineEventHandler, getCookie, getQuery, setResponseHeader } from 'h3'
import { generateETag } from '../utils/hash'
import { DEMO_SESSION_COOKIE_NAME, verifyDemoSessionToken } from '../utils/demoCrypto'
import { getStaticEncryptedRows } from '../utils/encryptedDatatableFixture'

const { filterData } = useFilterLogic()
const { sortData } = useSortLogic()

const ENCRYPTED_COLUMNS = new Set(['name', 'email', 'salary'])

function extractCookieFromHeader(cookieHeader: string, cookieName: string): string | null {
	const prefix = `${cookieName}=`
	for (const part of cookieHeader.split(';')) {
		const trimmed = part.trim()
		if (trimmed.startsWith(prefix)) {
			const raw = trimmed.slice(prefix.length)
			try {
				return decodeURIComponent(raw)
			} catch {
				return raw
			}
		}
	}
	return null
}

async function isAuthenticatedDemoSession(event: unknown): Promise<boolean> {
	const ev = event as {
		node?: { req?: { headers?: Record<string, string | string[] | undefined> } }
	}
	if (typeof getCookie === 'function') {
		try {
			const cookieToken = getCookie(event as Parameters<typeof getCookie>[0], DEMO_SESSION_COOKIE_NAME)
			if (typeof cookieToken === 'string' && cookieToken.length > 0) {
				if (await verifyDemoSessionToken(cookieToken)) {
					return true
				}
			}
		} catch { /* ignore cookie read failure when event is not an HTTP request */ }
	}
	const headers = ev?.node?.req?.headers
	if (headers) {
		const sessionHeader = headers['x-demo-session']
		if (typeof sessionHeader === 'string' && sessionHeader.length > 0) {
			if (await verifyDemoSessionToken(sessionHeader)) {
				return true
			}
		}
		const cookieHeader = typeof headers.cookie === 'string' ? headers.cookie : ''
		if (cookieHeader) {
			const parsedCookie = extractCookieFromHeader(cookieHeader, DEMO_SESSION_COOKIE_NAME)
			if (parsedCookie && await verifyDemoSessionToken(parsedCookie)) {
				return true
			}
		}
	}
	return false
}

function evaluateBlindIndexLeaf(row: TDataRow, leaf: IDataFilter): boolean {
	const op = String(leaf.operator ?? '').toLowerCase().trim()
	const leafAny = leaf as unknown as { field?: unknown; value?: unknown }
	const fieldObj = leafAny.field

	// Direct descriptor form: { field: 'col', operator: 'contains', value: [...] }
	if (typeof fieldObj === 'string') {
		const col = fieldObj
		if (ENCRYPTED_COLUMNS.has(col)) return false
		if (col.endsWith('_trigrams') && op === EDataFilterOperator.Contains) {
			const rowTokens = Array.isArray(row[col]) ? new Set(row[col] as string[]) : null
			if (!rowTokens) return false
			const queryTokens: unknown[] = Array.isArray(leafAny.value) ? leafAny.value : [leafAny.value]
			return queryTokens.length > 0 && queryTokens.every((tok: unknown) => typeof tok === 'string' && rowTokens.has(tok))
		}
		return filterData([row], leaf).results.length > 0
	}

	// Object map form: { operator: 'contains', field: { name_trigrams: [...] } }
	if (fieldObj && typeof fieldObj === 'object' && !Array.isArray(fieldObj)) {
		const entries = Object.entries(fieldObj as Record<string, unknown>)
		if (entries.length === 0) return true
		for (const [col, val] of entries) {
			if (ENCRYPTED_COLUMNS.has(col)) return false
			if (col.endsWith('_trigrams') && op === EDataFilterOperator.Contains) {
				const rowTokens = Array.isArray(row[col]) ? new Set(row[col] as string[]) : null
				if (!rowTokens) return false
				const queryTokens: unknown[] = Array.isArray(val) ? val : [val]
				if (queryTokens.length === 0 || !queryTokens.every((tok: unknown) => typeof tok === 'string' && rowTokens.has(tok))) {
					return false
				}
			} else {
				const singleLeaf: IDataFilter = {
					operator: leaf.operator,
					field: { [col]: val },
					active: true
				}
				if (filterData([row], singleLeaf).results.length === 0) {
					return false
				}
			}
		}
		return true
	}

	return filterData([row], leaf).results.length > 0
}

function evaluateBlindIndexFilter(row: TDataRow, filter: IDataFilter): boolean {
	if (!filter || filter.active === false) return true

	const op = String(filter.operator ?? '').toLowerCase().trim()

	if (op === 'not') {
		const inner = (filter as unknown as { not?: IDataFilter }).not ?? filter.field
		if (Array.isArray(inner)) {
			return !inner.every(sub => evaluateBlindIndexFilter(row, sub as IDataFilter))
		}
		if (inner && typeof inner === 'object') {
			return !evaluateBlindIndexFilter(row, inner as IDataFilter)
		}
	}

	if (Array.isArray(filter.field)) {
		const children = filter.field as IDataFilter[]
		if (children.length === 0) return true
		if (op === EDataFilterOperator.Or) {
			return children.some(sub => evaluateBlindIndexFilter(row, sub))
		}
		if (op === EDataFilterOperator.Nand) {
			return !children.every(sub => evaluateBlindIndexFilter(row, sub))
		}
		if (op === EDataFilterOperator.Nor) {
			return !children.some(sub => evaluateBlindIndexFilter(row, sub))
		}
		return children.every(sub => evaluateBlindIndexFilter(row, sub))
	}

	if (
		filter.field &&
		typeof filter.field === 'object' &&
		('operator' in filter.field || 'and' in filter.field || 'or' in filter.field || 'nand' in filter.field || 'nor' in filter.field || 'not' in filter.field)
	) {
		return evaluateBlindIndexFilter(row, filter.field as IDataFilter)
	}

	return evaluateBlindIndexLeaf(row, filter)
}

/**
 * --- Blind Index Demo Endpoint (plaintext-free at rest) ---
 * This showcase demo endpoint serves ONLY AES-256-GCM encrypted rows and HMAC-SHA256 blind-index/trigram
 * tokens (`encryptedDatatableFixture.ts`), so no plaintext records are persisted or served.
 *
 * This demo is NOT zero-knowledge: the server process keeps the public sandbox HMAC key and passphrase in
 * memory (to build the fixture's blind indices and ciphertexts), and `/api/demoCryptoSession` hands both
 * to any caller. Production apps must provision keys via KMS or key agreement instead.
 *
 * The client (`CAPIFlatServerDataProvider`) receives the HMAC key and rewrites filters locally via
 * `rewriteEncryptedFilters` into `*_bidx`, `*_trigrams`, or `*_bucket` token queries before sending
 * them over HTTP. The server evaluates those opaque token filters against the stored tokens.
 * Unauthenticated requests do not receive `rowCount` to prevent cardinality/existence leakage.
 */
export default defineEventHandler(async (event) => {
	const eventWithQuery = event as { query?: Record<string, unknown>, node?: { req?: { url?: string } } }
	const parsedGetQuery = typeof getQuery === 'function' ? getQuery(event) : null
	let query = (parsedGetQuery && Object.keys(parsedGetQuery).length > 0 ? parsedGetQuery : null) || eventWithQuery.query || {}
	if ((!query || Object.keys(query).length === 0) && eventWithQuery.node?.req?.url?.includes('?')) {
		const urlStr = eventWithQuery.node.req.url
		const searchParams = new URLSearchParams(urlStr.slice(urlStr.indexOf('?')))
		const parsedQuery: Record<string, string> = {}
		searchParams.forEach((val, key) => {
			parsedQuery[key] = val
		})
		query = parsedQuery
	}
	const isAuthenticated = await isAuthenticatedDemoSession(event)
	const cacheKey = `/api/encryptedDataList:${isAuthenticated ? 'auth' : 'anon'}:${JSON.stringify(query)}`

	let resultData: IDataResult | null = null

	// Safe cache lookup (compatible with Cloudflare stateless environments)
	try {
		const cacheProvider = CServerSessionCache.getInstance()
		if (cacheProvider) {
			const cacheData = await cacheProvider.get(cacheKey, event)
			if (cacheData) {
				resultData = cacheData as IDataResult
			}
		}
	} catch (e) {
		console.warn('[API] encryptedDataList.get - Cache lookup skipped:', e)
	}

	if (!resultData) {
		const allRows = await getStaticEncryptedRows()

		// Parse pagination parameters
		const pageNumber = query.pageNumber ? parseInt(query.pageNumber as string, 10) : 1
		const pageSize = query.pageSize ? parseInt(query.pageSize as string, 10) : 10

		// Parse optional filter (supports both JSON string in GET query and native object in POST body)
		let filter: IDataFilter | undefined = undefined
		if (query.filter && typeof query.filter === 'object' && 'operator' in query.filter) {
			filter = query.filter as IDataFilter
		} else if (query.filter && typeof query.filter === 'string' && query.filter.trim() !== '' && query.filter !== 'null' && query.filter !== 'undefined') {
			try {
				const parsed = JSON.parse(query.filter)
				if (parsed && typeof parsed === 'object' && parsed.operator) {
					filter = parsed as IDataFilter
				}
			} catch (e) {
				console.warn('[API] encryptedDataList.get - Failed to parse filter:', e)
			}
		}

		// Parse optional sortList
		let sortList: IDataSort[] | undefined = undefined
		if (query.sortList) {
			try {
				const rawSort = Array.isArray(query.sortList) ? query.sortList : [query.sortList]
				const parsedSort: IDataSort[] = []
				for (const item of rawSort) {
					if (typeof item === 'string' && item.trim() !== '') {
						parsedSort.push(JSON.parse(item) as IDataSort)
					} else if (typeof item === 'object' && item !== null) {
						parsedSort.push(item as IDataSort)
					}
				}
				if (parsedSort.length > 0) {
					sortList = parsedSort
				}
			} catch (e) {
				console.warn('[API] encryptedDataList.get - Failed to parse sortList:', e)
			}
		}

		// Optional direct search parameter (evaluates strictly against unencrypted public fields)
		const directSearch = query.search && typeof query.search === 'string' ? query.search.trim() : undefined

		let filteredRows: TDataRow[] = allRows

		// Apply structured IDataFilter using blind-index/trigram/bucket tokens or public fields
		if (filter && filter.active !== false) {
			filteredRows = filteredRows.filter(row => evaluateBlindIndexFilter(row, filter))
		}

		// Direct search matches only unencrypted public fields (role, department, status);
		// encrypted fields (name, email, salary) are never decrypted or hashed server-side.
		if (directSearch) {
			const searchLower = directSearch.toLowerCase()
			filteredRows = filteredRows.filter(row => {
				const roleMatch = typeof row.role === 'string' && row.role.toLowerCase().includes(searchLower)
				const deptMatch = typeof row.department === 'string' && row.department.toLowerCase().includes(searchLower)
				const statusMatch = typeof row.status === 'string' && row.status.toLowerCase().includes(searchLower)
				return roleMatch || deptMatch || statusMatch
			})
		}

		// Apply sort on unencrypted columns (id, role, department, status)
		if (sortList && sortList.length > 0) {
			filteredRows = sortData(sortList, filteredRows)
		}

		// Apply pagination
		const startIndex = (pageNumber - 1) * pageSize
		const endIndex = startIndex + pageSize
		const paginatedRows = filteredRows.slice(startIndex, endIndex)

		// Sanitize output rows: strictly expose only encrypted envelopes and public fields.
		// Never leak in-memory search token metadata or plaintext.
		const cleanRows = paginatedRows.map(r => ({
			id: r.id,
			name: r.name,
			email: r.email,
			role: r.role,
			department: r.department,
			salary: r.salary,
			status: r.status
		}))

		resultData = isAuthenticated
			? ({
				rows: cleanRows,
				rowCount: filteredRows.length
			} as IDataResult)
			: ({
				rows: cleanRows
			} as unknown as IDataResult)

		// Cloudflare stateless session caching
		try {
			const cacheProvider = CServerSessionCache.getInstance()
			if (cacheProvider) {
				await cacheProvider.set(cacheKey, resultData, 60 * 60 * 1000, event)
			}
		} catch (e) {
			console.warn('[API] encryptedDataList.get - Cache set skipped:', e)
		}
	}

	// Generate ETag by hashing the result data
	const etag = generateETag(resultData)

	try {
		if (typeof setResponseHeader === 'function') {
			setResponseHeader(event, 'ETag', etag)
			setResponseHeader(event, 'Cache-Control', 'no-cache')
		}
	} catch { /* ignore response header failure in non-HTTP contexts */ }

	return resultData
})
