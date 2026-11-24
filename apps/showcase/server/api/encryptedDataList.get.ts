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
import { defineEventHandler, getQuery, setResponseHeader } from 'h3'
import { generateETag } from '../utils/hash'
import {
	getStaticEncryptedRows,
	getStaticEncryptedSearchIndex
} from '../utils/encryptedDatatableFixture'

const { filterData } = useFilterLogic()
const { sortData } = useSortLogic()

/**
 * --- Architectural & Trust Model Notice (BUG-034 / TASK-124) ---
 * This endpoint is a showcase demonstration of server-side blind indexing over records encrypted at rest.
 * Because Cloudflare Workers are stateless and public showcase endpoints receive unauthenticated bot/crawler
 * traffic across cold isolates, the 100 AES-256-GCM encrypted rows and their HMAC-SHA256 blind-index/trigram
 * tokens are precomputed in `encryptedDatatableFixture.ts` so cold Worker isolates perform zero row-encryption
 * or PBKDF2 key-stretching operations at request time (<2 ms CPU budget).
 *
 * In a true End-to-End Encrypted (E2EE) zero-plaintext production architecture:
 * 1. The client holds the HMAC search key and executes `rewriteEncryptedFilters` locally in the browser.
 * 2. The client transmits ONLY opaque blind index hashes (e.g. `name_bidx = <hash>`) over the wire.
 * 3. The server never receives raw search terms or plaintext queries over HTTP.
 *
 * Security Disclosures:
 * - Deterministic equality tokens leak frequency distribution histograms (vulnerable to dictionary attacks on low-entropy fields).
 * - Trigram tokens leak approximate string length and character combinations.
 * - Safe for high-entropy fields with dedicated index keys (email, SSN/tax ID, account numbers); unsafe for low-entropy enum fields.
 */
export default defineEventHandler(async (event) => {
	const eventWithQuery = event as { query?: Record<string, unknown>, node?: { req?: { url?: string } } }
	let query = (typeof getQuery === 'function' ? getQuery(event) : null) || eventWithQuery.query || {}
	if ((!query || Object.keys(query).length === 0) && eventWithQuery.node?.req?.url?.includes('?')) {
		const urlStr = eventWithQuery.node.req.url
		const searchParams = new URLSearchParams(urlStr.slice(urlStr.indexOf('?')))
		const parsedQuery: Record<string, string> = {}
		searchParams.forEach((val, key) => {
			parsedQuery[key] = val
		})
		query = parsedQuery
	}
	const cacheKey = '/api/encryptedDataList' + JSON.stringify(query)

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
		const allRows = getStaticEncryptedRows()

		// Parse pagination parameters
		const pageNumber = query.pageNumber ? parseInt(query.pageNumber as string, 10) : 1
		const pageSize = query.pageSize ? parseInt(query.pageSize as string, 10) : 10

		// Parse optional filter
		let filter: IDataFilter | undefined = undefined
		if (query.filter && typeof query.filter === 'string' && query.filter.trim() !== '' && query.filter !== 'null' && query.filter !== 'undefined') {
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

		// Optional direct search parameter
		const directSearch = query.search && typeof query.search === 'string' ? query.search.trim() : undefined

		let filteredRows: TDataRow[] = allRows

		// Apply structured IDataFilter
		if (filter && filter.active !== false) {
			const searchIndex = await getStaticEncryptedSearchIndex()
			const encryptedEvaluator = await searchIndex.createFilterEvaluator(filter)
			if (encryptedEvaluator) {
				filteredRows = filteredRows.filter(row => encryptedEvaluator(row))
			} else {
				// Fallback to unencrypted filter evaluation for plain fields (e.g. role, department, status)
				const { results } = filterData(filteredRows, filter)
				filteredRows = results
			}
		}

		// Apply direct search across encrypted fields (name, email) and plain fields (role, department)
		if (directSearch) {
			const searchIndex = await getStaticEncryptedSearchIndex()
			const isShortQuery = directSearch.length < searchIndex.minSearchLength
			const hasResolver = searchIndex.hasDecryptedRowResolver()

			const nameFilter: IDataFilter = {
				operator: EDataFilterOperator.In,
				field: { name: directSearch },
				active: true
			}
			const emailFilter: IDataFilter = {
				operator: EDataFilterOperator.In,
				field: { email: directSearch },
				active: true
			}

			const nameEvaluator = (!isShortQuery || hasResolver)
				? await searchIndex.createFilterEvaluator(nameFilter)
				: null
			const emailEvaluator = (!isShortQuery || hasResolver)
				? await searchIndex.createFilterEvaluator(emailFilter)
				: null

			const searchLower = directSearch.toLowerCase()

			filteredRows = filteredRows.filter(row => {
				const nameMatch = nameEvaluator ? nameEvaluator(row) : false
				const emailMatch = emailEvaluator ? emailEvaluator(row) : false
				const roleMatch = typeof row.role === 'string' && row.role.toLowerCase().includes(searchLower)
				const deptMatch = typeof row.department === 'string' && row.department.toLowerCase().includes(searchLower)
				return nameMatch || emailMatch || roleMatch || deptMatch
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

		resultData = {
			rows: cleanRows,
			rowCount: filteredRows.length
		} as IDataResult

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
	} catch {}

	return resultData
})
