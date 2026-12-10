import { type IDataResult, CServerSessionCache } from '@katlux/providers'
import { generateETag } from '../../utils/hash'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

interface IHeatmapRow {
	id: number
	row: string
	column: string
	value: number
}

function generateHeatmap(days: string[], hoursCount: number): IHeatmapRow[] {
	const rows: IHeatmapRow[] = []
	let id = 1
	for (const day of days) {
		for (let h = 0; h < hoursCount; h++) {
			const hourStr = `${String(h).padStart(2, '0')}:00`
			rows.push({ id: id++, row: day, column: hourStr, value: Math.round(Math.random() * 100) })
		}
	}
	return rows
}

const SMALL_DATA = generateHeatmap(DAYS, 6)     // 42 rows
const LARGE_DATA = generateHeatmap(DAYS, 24)    // 168 rows

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const size = query.size === 'large' ? 'large' : 'small'
	const cacheKey = `/api/charts/heatmap?size=${size}`
	let resultData: IDataResult<IHeatmapRow> | null = null

	try {
		const cacheProvider = CServerSessionCache.getInstance()
		if (cacheProvider) resultData = await cacheProvider.get(cacheKey, event) as IDataResult<IHeatmapRow> | null
	} catch (e) {
		console.warn('[API/charts] heatmap.get - Cache get error:', e)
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
			console.warn('[API/charts] heatmap.get - Cache set error:', e)
		}
	}

	const etag = generateETag(resultData)
	setResponseHeader(event, 'ETag', etag)
	setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
	const ifNoneMatch = getRequestHeader(event, 'if-none-match')
	if (ifNoneMatch === etag) { setResponseStatus(event, 304); return '' }

	return resultData
})
