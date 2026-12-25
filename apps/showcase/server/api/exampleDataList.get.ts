import { type IDataFilter, type IDataResult, type IDataSort, type TDataRow, CServerSessionCache, useFilterLogic, useSortLogic } from '@katlux/providers'
import { globalStorage } from '../utils/memoryStorage';
import { generateETag } from '../utils/hash';
import { createGetOnlyCacheOptions, hasBustQueryParam } from '../utils/nitroCache';

const { filterData } = useFilterLogic()
const { sortData } = useSortLogic()

const DEFAULT_ROW_COUNT = 200

// Generate data rows function
const _generateRows = (size: number = DEFAULT_ROW_COUNT) => {
	const firstNames = [
		'John',
		'Jane',
		'Michael',
		'Sarah',
		'David',
		'Lisa',
		'Robert',
		'Jennifer',
		'Christopher',
		'Amanda',
		'Daniel',
		'Jessica',
		'Matthew',
		'Ashley',
		'James',
		'Stephanie',
		'Andrew',
		'Nicole',
		'Kevin',
		'Rachel',
		'Ryan',
		'Lauren',
		'Brandon',
		'Megan',
		'Tyler',
		'Samantha',
		'Justin',
		'Brittany',
		'Nathan',
		'Kayla',
		'Jonathan',
		'Crystal',
		'Aaron',
		'Danielle',
		'Zachary',
		'Heather',
		'Jordan',
		'Monica',
		'Austin',
		'Tiffany',
		'Caleb',
		'Vanessa',
		'Ethan',
		'Maria',
		'Noah',
		'Angela',
		'Lucas',
		'Rebecca',
		'Gabriel',
		'Michelle',
		'Isaac',
		'Kimberly',
		'Owen',
		'Christina',
		'Landon',
		'Stephanie',
		'Hunter',
		'Amber',
		'Connor',
		'Sara',
		'Carter',
		'Kelly',
		'Wyatt',
		'Amy',
		'Eli',
		'Laura',
		'Mason',
		'Lisa',
		'Logan',
		'Nancy',
		'Sebastian',
		'Donna',
		'Henry',
		'Carol',
		'Jack',
		'Ruth',
		'Owen',
		'Sharon',
		'Luke',
		'Deborah',
		'Grayson',
		'Janet',
		'Jaxon',
		'Diane',
		'Maverick',
		'Frances',
		'Elias',
		'Kathryn',
		'Theodore',
		'Virginia',
		'Asher',
		'Beverly',
		'Silas',
		'Dorothy',
		'Josiah',
		'Betty',
		'Ezra',
		'Helen',
		'Miles',
		'Alice',
	]

	const lastNames = [
		'Doe',
		'Smith',
		'Johnson',
		'Williams',
		'Brown',
		'Davis',
		'Miller',
		'Wilson',
		'Moore',
		'Taylor',
		'Anderson',
		'Thomas',
		'Jackson',
		'White',
		'Harris',
		'Martin',
		'Thompson',
		'Garcia',
		'Martinez',
		'Robinson',
		'Clark',
		'Rodriguez',
		'Lewis',
		'Lee',
		'Walker',
		'Hall',
		'Allen',
		'Young',
		'King',
		'Wright',
		'Lopez',
		'Hill',
		'Scott',
		'Green',
		'Adams',
		'Baker',
		'Gonzalez',
		'Nelson',
		'Carter',
		'Mitchell',
		'Perez',
		'Roberts',
		'Turner',
		'Phillips',
		'Campbell',
		'Parker',
		'Evans',
		'Edwards',
		'Collins',
		'Stewart',
		'Sanchez',
		'Morris',
		'Rogers',
		'Reed',
		'Cook',
		'Morgan',
		'Bell',
		'Murphy',
		'Bailey',
		'Rivera',
		'Cooper',
		'Richardson',
		'Cox',
		'Howard',
		'Ward',
		'Torres',
		'Peterson',
		'Gray',
		'Ramirez',
		'James',
		'Watson',
		'Brooks',
		'Kelly',
		'Sanders',
		'Price',
		'Bennett',
		'Wood',
		'Barnes',
		'Ross',
		'Henderson',
		'Coleman',
		'Jenkins',
		'Perry',
		'Powell',
		'Long',
		'Patterson',
		'Hughes',
		'Flores',
		'Washington',
		'Butler',
		'Simmons',
		'Foster',
		'Gonzales',
		'Bryant',
		'Alexander',
		'Russell',
		'Griffin',
		'Diaz',
		'Hayes',
		'Myers',
	]

	const dataRows = []
	for (let i = 1; i <= size; i++) {
		let firstName: string
		let lastName: string
		if (i === 1) {
			firstName = 'Alice'
			lastName = 'Anderson'
		} else if (i === 2) {
			firstName = 'Aaron'
			lastName = 'Adams'
		} else {
			// Deterministic pseudo-random distribution so showcase BDD tests never flake on row order/IDs
			const seed1 = (i * 1103515245 + 12345) >>> 0
			const seed2 = (i * 22695477 + 1) >>> 0
			firstName = firstNames[seed1 % firstNames.length]
			lastName = lastNames[seed2 % lastNames.length]
			if (firstName === 'Aaron' && lastName === 'Adams') {
				lastName = lastNames[(seed2 + 1) % lastNames.length]
			}
		}
		const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`

		dataRows.push({
			id: i,
			name: `${firstName} ${lastName}`,
			email: email,
		})
	}
	return dataRows
}

export default defineCachedEventHandler(async (event) => {
	const query = getQuery(event)
	const shouldBust = hasBustQueryParam(event)
	const cacheKey = '/api/exampleDataList' + JSON.stringify(query)

	let resultData: IDataResult | null = null

	// Safe cache lookup (compatible with Cloudflare stateless environments)
	if (!shouldBust) {
		try {
			const cacheProvider = CServerSessionCache.getInstance()
			if (cacheProvider) {
				const cacheData = await cacheProvider.get(cacheKey, event)
				if (cacheData) {
					resultData = cacheData as IDataResult
				}
			}
		} catch (e) {
			console.warn('[API] exampleDataList.get - Cache lookup skipped:', e)
		}
	}

	if (!resultData) {
		// Ensure data exists (lazy initialization avoids cold-start CPU work on imports and cache hits)
		if (!globalStorage.datatable || globalStorage.datatable.length === 0) {
			globalStorage.datatable = _generateRows(DEFAULT_ROW_COUNT)
		}

		// Parse optional parameters safely
		const pageNumber = query.pageNumber
			? parseInt(query.pageNumber as string, 10)
			: undefined
		const pageSize = query.pageSize
			? parseInt(query.pageSize as string, 10)
			: undefined

		let filter: IDataFilter | undefined = undefined
		if (query.filter && typeof query.filter === 'string' && query.filter.trim() !== '' && query.filter !== 'null' && query.filter !== 'undefined') {
			try {
				const parsed = JSON.parse(query.filter)
				if (parsed && typeof parsed === 'object' && parsed.operator) {
					filter = parsed as IDataFilter
				}
			} catch (e) {
				console.warn('[API] exampleDataList.get - Failed to parse filter:', e)
			}
		}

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
				console.warn('[API] exampleDataList.get - Failed to parse sortList:', e)
			}
		}

		const allData = globalStorage.datatable

		// Apply filter
		let filteredData: TDataRow[]
		if (!filter || !filter.active) filteredData = allData
		else {
			const { results } = filterData(allData, filter as IDataFilter)
			filteredData = results
		}

		// Apply sort
		if (sortList !== undefined && sortList.length > 0) {
			filteredData = sortData(sortList, filteredData)
		}

		// Apply pagination / Final result construction
		if (pageNumber === undefined || pageSize === undefined) {
			resultData = {
				rows: filteredData,
				rowCount: filteredData.length,
			} as IDataResult
		} else {
			const startIndex = (pageNumber - 1) * pageSize
			const endIndex = startIndex + pageSize
			resultData = {
				rows: filteredData.slice(startIndex, endIndex),
				rowCount: filteredData.length,
			} as IDataResult
		}

		if (!shouldBust) {
			try {
				const cacheProvider = CServerSessionCache.getInstance()
				if (cacheProvider) {
					await cacheProvider.set(cacheKey, resultData, 60 * 60 * 1000, event)
				}
			} catch (e) {
				console.warn('[API] exampleDataList.get - Cache set skipped:', e)
			}
		}
	}

	// Generate ETag by hashing the result data
	const etag = generateETag(resultData)

	setResponseHeader(event, 'ETag', etag)
	setResponseHeader(
		event,
		'Cache-Control',
		shouldBust ? 'no-store' : 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'
	)

	return resultData
}, createGetOnlyCacheOptions('exampleDataList'))

