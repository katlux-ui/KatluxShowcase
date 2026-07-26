import { ECacheStrategy, EDataFilterOperator, type IDataFilter, type IDataResult, type IDataSort, type TDataRow, CSessionCache } from '@katlux/providers'
import { useFilterLogic } from '@katlux/toolkit/composables/useFilterLogic'
import { useSortLogic } from '@katlux/toolkit/composables/useSortLogic'
import { globalStorage } from '~/server/utils/memoryStorage';
import { createHash } from 'node:crypto'

const { evaluateFilter, filterData } = useFilterLogic()
const { sortData } = useSortLogic()

// Generate data rows function
const _generateRows = (size: number = 1000) => {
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
		const firstName =
			firstNames[Math.floor(Math.random() * firstNames.length)]
		const lastName =
			lastNames[Math.floor(Math.random() * lastNames.length)]
		const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`

		dataRows.push({
			id: i,
			name: `${firstName} ${lastName}`,
			email: email,
		})
	}
	return dataRows
}

globalStorage.datatable = _generateRows(1000);

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const cacheProvider = CSessionCache.getInstance()
	const cacheKey = '/api/exampleDataList' + JSON.stringify(query)

	let resultData: any = null

	if (cacheProvider) {
		const cacheData = await cacheProvider.get(cacheKey, event)
		if (cacheData) {
			console.log(`[API] exampleDataList.get - Returning cached data`)
			resultData = cacheData
		}
	}

	if (!resultData) {
		const delay = 4000
		await new Promise(resolve => setTimeout(resolve, delay))
		console.log(`[API] exampleDataList.get - Processing request after ${delay}ms delay`)

		// Parse optional parameters safely
		const pageNumber = query.pageNumber
			? parseInt(query.pageNumber as string, 10)
			: undefined
		const pageSize = query.pageSize
			? parseInt(query.pageSize as string, 10)
			: undefined

		let filter: IDataFilter | undefined = undefined
		if (query.filter && typeof query.filter === 'string' && query.filter.trim() !== '') {
			try {
				filter = JSON.parse(query.filter) as IDataFilter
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

		if (!allData) {
			throw createError({
				statusCode: 500,
				statusMessage: 'Failed to fetch data'
			})
		}

		// Apply filter
		let filteredData: TDataRow[]
		if (filter === undefined) filteredData = allData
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
				rows: allData,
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

		if (cacheProvider) {
			await cacheProvider.set(cacheKey, resultData, 60 * 60 * 1000, event)
		}
	}

	// 304 Logic
	// Generate ETag by hashing the result data
	const etag = createHash('md5').update(JSON.stringify(resultData)).digest('hex')

	setResponseHeader(event, 'ETag', etag)
	setResponseHeader(event, 'Cache-Control', 'no-cache')

	const ifNoneMatch = getRequestHeader(event, 'if-none-match')
	if (ifNoneMatch === etag) {
		console.log(`[API] exampleDataList.get - Returning 304 Not Modified (ETag: ${etag})`)
		setResponseStatus(event, 304)
		return ""
	}

	return resultData
})

