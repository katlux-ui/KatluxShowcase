import {
	ECacheStrategy,
	EDataFilterOperator,
	type IDataFilter,
	type IDataResult,
	type IDataSort,
	type TDataRow,
	CServerSessionCache,
	CWebCryptoEncryptionProvider,
	CSearchIndex,
	useFilterLogic,
	useSortLogic
} from '@katlux/providers'
import { defineEventHandler, getQuery, setResponseHeader } from 'h3'
import { globalStorage } from '../utils/memoryStorage'
import { generateETag } from '../utils/hash'
import { DEMO_SERVER_PASSPHRASE, DEMO_HMAC_KEY as CENTRAL_DEMO_HMAC_KEY } from '../../config/demoCrypto'

const { filterData } = useFilterLogic()
const { sortData } = useSortLogic()

/**
 * --- Architectural & Trust Model Notice (BUG-034) ---
 * This endpoint is a showcase demonstration of server-side blind indexing over records encrypted at rest.
 * In this demo, the server maintains the demo encryption key and HMAC key in memory to simulate a self-contained
 * stateless backend worker. When queries arrive, the server computes HMAC blind indices in memory to filter rows.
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
const DEMO_ENCRYPTION_KEY = DEMO_SERVER_PASSPHRASE
const DEMO_HMAC_KEY = CENTRAL_DEMO_HMAC_KEY

const FIRST_NAMES = [
	'Alexander', 'Elena', 'Sophia', 'Liam', 'Marcus', 'Aria', 'Julian', 'Isabella',
	'Gabriel', 'Nora', 'Darius', 'Chloe', 'Adrian', 'Zoe', 'Lucas', 'Maya',
	'Viktor', 'Amara', 'Sebastian', 'Leila', 'Roman', 'Freya', 'Kaelen', 'Sienna',
	'Elias', 'Mira', 'Damian', 'Naomi', 'Cassian', 'Talia', 'Tobias', 'Camila',
	'Soren', 'Alina', 'Felix', 'Rowan', 'Dominic', 'Giselle', 'Orion', 'Valerie'
]

const LAST_NAMES = [
	'Vance', 'Sterling', 'Blackwood', 'Chen', 'O\'Connor', 'Moreau', 'Hawthorne', 'Rostova',
	'Kovacs', 'Mercer', 'Nakamura', 'Sinclair', 'Winter', 'Alvarez', 'Lindqvist', 'De Vries',
	'Ashford', 'Serrano', 'Castillo', 'Vargas', 'Holt', 'Cross', 'Barrett', 'Donovan',
	'Kaufman', 'Solomon', 'Novak', 'Reyes', 'Monroe', 'Holloway', 'Sloan', 'Carver'
]

const ROLES = [
	'Chief Information Security Officer',
	'Principal Security Architect',
	'Lead Cryptographic Engineer',
	'Senior DevSecOps Specialist',
	'Threat Intelligence Researcher',
	'Cloud Compliance Officer',
	'Penetration Tester',
	'Incident Response Lead',
	'Security Operations Analyst',
	'Zero-Trust Systems Engineer'
]

const DEPARTMENTS = [
	'Information Security',
	'Cryptographic Engineering',
	'Cloud Infrastructure',
	'Governance & Risk',
	'Threat Defense'
]

const STATUSES = ['Active', 'Active', 'Active', 'Remote', 'Remote', 'On Leave']

/**
 * Deterministically generates exactly 100 enterprise records with encrypted fields
 * and pre-computed HMAC-SHA256 blind indices and trigram search sets.
 */
async function _generateEncryptedRecords(count: number = 100): Promise<{ rows: TDataRow[]; searchIndex: CSearchIndex; plainMap: Map<number, any> }> {
	// Cloudflare Workers (workerd) caps WebCrypto PBKDF2 at 100,000 iterations; use HKDF + kdfIterations: 100_000 on server routes
	const cipher = new CWebCryptoEncryptionProvider(DEMO_ENCRYPTION_KEY, { kdf: 'hkdf', kdfIterations: 100_000 })
	const searchIndex = new CSearchIndex(DEMO_HMAC_KEY, ['name', 'email'], { kdfIterations: 100_000 })

	const plainRecords: Array<{
		id: number
		name: string
		email: string
		role: string
		department: string
		salary: string
		status: string
	}> = []

	for (let i = 1; i <= count; i++) {
		const firstName = FIRST_NAMES[(i * 7 + 3) % FIRST_NAMES.length]
		const lastName = LAST_NAMES[(i * 11 + 5) % LAST_NAMES.length]
		const name = `${firstName} ${lastName}`
		const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@cybersec.corp`
		const role = ROLES[(i * 3 + 1) % ROLES.length]
		const department = DEPARTMENTS[(i * 2) % DEPARTMENTS.length]
		const salaryNum = 120000 + ((i * 3821) % 95000)
		const salary = `$${salaryNum.toLocaleString('en-US')}`
		const status = STATUSES[(i * 5) % STATUSES.length]

		plainRecords.push({
			id: i,
			name,
			email,
			role,
			department,
			salary,
			status
		})
	}

	const plainMap = new Map<number, any>(plainRecords.map(p => [p.id, p]))
	searchIndex.setDecryptedRowResolver(row => plainMap.get(row.id))

	const encryptedRows: TDataRow[] = []

	for (const plain of plainRecords) {
		// Encrypt sensitive fields with AES-256-GCM
		const encName = await cipher.encryptField(plain.name, { recordId: plain.id, fieldName: 'name' })
		const encEmail = await cipher.encryptField(plain.email, { recordId: plain.id, fieldName: 'email' })
		const encSalary = await cipher.encryptField(plain.salary, { recordId: plain.id, fieldName: 'salary' })

		const encryptedRow: TDataRow = {
			id: plain.id,
			name: encName,
			email: encEmail,
			role: plain.role,
			department: plain.department,
			salary: encSalary,
			status: plain.status
		}

		// Index the decrypted plaintext into the blind search index (token + trigrams)
		await searchIndex.indexRowDecrypted(encryptedRow, {
			name: plain.name,
			email: plain.email
		})

		encryptedRows.push(encryptedRow)
	}

	return { rows: encryptedRows, searchIndex, plainMap }
}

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
		// Ensure data exists (lazy initialization for stateless/serverless Cloudflare workers)
		if (!globalStorage.encryptedDatatable || globalStorage.encryptedDatatable.length === 0 || !globalStorage.encryptedSearchIndex) {
			const { rows, searchIndex, plainMap } = await _generateEncryptedRecords(100)
			globalStorage.encryptedDatatable = rows
			globalStorage.encryptedSearchIndex = searchIndex
			;(globalStorage as any).encryptedPlainMap = plainMap
		}

		const allRows = globalStorage.encryptedDatatable
		const searchIndex: CSearchIndex = globalStorage.encryptedSearchIndex
		const plainMap: Map<number, any> | undefined = (globalStorage as any).encryptedPlainMap
		if (plainMap && searchIndex) {
			searchIndex.setDecryptedRowResolver(row => plainMap.get(row.id))
		}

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
