import { type IDataResult, CServerSessionCache } from '@katlux/providers'
import { generateETag } from '../../utils/hash'

const GROUPS = ['Group A', 'Group B', 'Group C']

interface IScatterRow {
	id: number
	group: string
	x: number
	y: number
	size: number
}

function generateScatter(count: number): IScatterRow[] {
	const rows: IScatterRow[] = []
	for (let i = 1; i <= count; i++) {
		const group = GROUPS[(i - 1) % GROUPS.length]
		rows.push({
			id: i,
			group,
			x: Math.round(Math.random() * 500),
			y: Math.round(Math.random() * 500),
			size: Math.round(5 + Math.random() * 45)
		})
	}
	return rows
}

const SMALL_DATA = generateScatter(30)
const LARGE_DATA = generateScatter(500)

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const size = query.size === 'large' ? 'large' : 'small'
	const cacheKey = `/api/charts/scatter?size=${size}`
	let resultData: IDataResult<IScatterRow> | null = null

	try {
		const cacheProvider = CServerSessionCache.getInstance()
		if (cacheProvider) resultData = await cacheProvider.get(cacheKey, event) as IDataResult<IScatterRow> | null
	} catch (e) {
		console.warn('[API/charts] scatter.get - Cache get error:', e)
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
			console.warn('[API/charts] scatter.get - Cache set error:', e)
		}
	}

	const etag = generateETag(resultData)
	setResponseHeader(event, 'ETag', etag)
	setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
	const ifNoneMatch = getRequestHeader(event, 'if-none-match')
	if (ifNoneMatch === etag) { setResponseStatus(event, 304); return '' }

	return resultData
})
