import { type IDataResult, CServerSessionCache } from '@katlux/providers'
import { generateETag } from '../../utils/hash'

// Categories data: { id, category, group, value }
const GROUPS = ['Group A', 'Group B', 'Group C']
const CATS_SMALL = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
const CATS_LARGE = Array.from({ length: 100 }, (_, i) => `Cat ${i + 1}`)

interface ICategoryRow {
	id: number
	category: string
	group: string
	value: number
}

function generateCategories(cats: string[]): ICategoryRow[] {
	const rows: ICategoryRow[] = []
	let id = 1
	for (const category of cats) {
		for (const group of GROUPS) {
			rows.push({ id: id++, category, group, value: Math.round(20 + Math.random() * 200) })
		}
	}
	return rows
}

const SMALL_DATA = generateCategories(CATS_SMALL)    // 18 rows
const LARGE_DATA = generateCategories(CATS_LARGE)    // 300 rows

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const size = query.size === 'large' ? 'large' : 'small'
	const cacheKey = `/api/charts/categories?size=${size}`
	let resultData: IDataResult<ICategoryRow> | null = null

	try {
		const cacheProvider = CServerSessionCache.getInstance()
		if (cacheProvider) resultData = await cacheProvider.get(cacheKey, event) as IDataResult<ICategoryRow> | null
	} catch (e) {
		console.warn('[API] categories.get - Cache error:', e)
	}

	if (!resultData) {
		const allData = size === 'large' ? LARGE_DATA : SMALL_DATA
		const pageNumber = query.pageNumber ? parseInt(query.pageNumber as string) : undefined
		const pageSize = query.pageSize ? parseInt(query.pageSize as string) : undefined

		if (pageNumber !== undefined && pageSize !== undefined) {
			const start = (pageNumber - 1) * pageSize
			resultData = { rows: allData.slice(start, start + pageSize), rowCount: allData.length }
		} else {
			resultData = { rows: allData, rowCount: allData.length }
		}
		try {
			const cacheProvider = CServerSessionCache.getInstance()
			if (cacheProvider) await cacheProvider.set(cacheKey, resultData, 60 * 60 * 1000, event)
		} catch (e) {
			console.warn('[API/charts] categories.get - Cache set error:', e)
		}
	}

	const etag = generateETag(resultData)
	setResponseHeader(event, 'ETag', etag)
	setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
	const ifNoneMatch = getRequestHeader(event, 'if-none-match')
	if (ifNoneMatch === etag) { setResponseStatus(event, 304); return '' }

	return resultData
})
