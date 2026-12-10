import { type IDataResult, CServerSessionCache } from '@katlux/providers'
import { generateETag } from '../../utils/hash'

interface ITimeseriesRow {
	id: number
	date: string
	series: string
	value: number
}

function generateTimeseries(count: number): ITimeseriesRow[] {
	const rows: ITimeseriesRow[] = []
	const now = new Date('2026-01-01T00:00:00Z')
	let valA = 100
	let valB = 50

	for (let i = 1; i <= count; i++) {
		const d = new Date(now.getTime() + (i - 1) * 3600 * 1000)
		valA += Math.round((Math.random() - 0.48) * 10)
		valB += Math.round((Math.random() - 0.48) * 8)
		rows.push(
			{ id: (i - 1) * 2 + 1, date: d.toISOString(), series: 'Series A', value: valA },
			{ id: (i - 1) * 2 + 2, date: d.toISOString(), series: 'Series B', value: valB }
		)
	}
	return rows
}

const SMALL_DATA = generateTimeseries(24)     // 24 hours
const LARGE_DATA = generateTimeseries(1000)   // 1000 hours

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const size = query.size === 'large' ? 'large' : 'small'
	const pageNumber = query.pageNumber ? parseInt(query.pageNumber as string) : undefined
	const pageSize = query.pageSize ? parseInt(query.pageSize as string) : undefined
	const delayMs = query.delay ? Math.min(500, Math.max(0, parseInt(query.delay as string) || 0)) : 0
	const cacheKey = pageNumber !== undefined && pageSize !== undefined
		? `/api/charts/timeseries?size=${size}&pageNumber=${pageNumber}&pageSize=${pageSize}`
		: `/api/charts/timeseries?size=${size}`
	let resultData: IDataResult<ITimeseriesRow> | null = null

	try {
		const cacheProvider = CServerSessionCache.getInstance()
		if (cacheProvider) resultData = await cacheProvider.get(cacheKey, event) as IDataResult<ITimeseriesRow> | null
	} catch (e) {
		console.warn('[API/charts] timeseries.get - Cache get error:', e)
	}

	if (!resultData) {
		const allData = size === 'large' ? LARGE_DATA : SMALL_DATA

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
			console.warn('[API/charts] timeseries.get - Cache set error:', e)
		}
	}

	if (delayMs > 0) {
		await new Promise(resolve => setTimeout(resolve, delayMs))
		return resultData
	}

	const etag = generateETag(resultData)
	setResponseHeader(event, 'ETag', etag)
	setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
	const ifNoneMatch = getRequestHeader(event, 'if-none-match')
	if (ifNoneMatch === etag) { setResponseStatus(event, 304); return '' }

	return resultData
})
