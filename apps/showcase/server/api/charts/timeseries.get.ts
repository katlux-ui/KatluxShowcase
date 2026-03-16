import { ECacheStrategy, type IDataResult, CSessionCache } from '@katlux/providers'
import { createHash } from 'node:crypto'

// Timeseries data: { id, date, series, value }
const SERIES_SMALL = ['Revenue', 'Users', 'Sessions']
const SERIES_LARGE = ['Revenue', 'Users', 'Sessions', 'Conversions', 'Bounce', 'Pages', 'Signups', 'Cancels', 'Upgrades', 'Referrals']

function generateTimeseries(days: number, seriesList: string[]) {
	const rows: any[] = []
	let id = 1
	const base = new Date('2025-01-01')
	for (const series of seriesList) {
		let prev = 50 + Math.random() * 100
		for (let d = 0; d < days; d++) {
			const date = new Date(base)
			date.setDate(base.getDate() + d)
			prev = Math.max(0, prev + (Math.random() - 0.48) * 20)
			rows.push({ id: id++, date: date.toISOString().split('T')[0], series, value: Math.round(prev * 10) / 10 })
		}
	}
	return rows
}

const SMALL_DATA = generateTimeseries(12, SERIES_SMALL)  // 36 rows
const LARGE_DATA = generateTimeseries(365, SERIES_LARGE) // 3650 rows

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const size = query.size === 'large' ? 'large' : 'small'
	const cacheKey = `/api/charts/timeseries?size=${size}`
	const cacheProvider = CSessionCache.getInstance()

	let resultData: IDataResult | null = null
	if (cacheProvider) {
		resultData = await cacheProvider.get(cacheKey, event) as IDataResult | null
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

		if (cacheProvider) await cacheProvider.set(cacheKey, resultData, 60 * 60 * 1000, event)
	}

	const etag = createHash('md5').update(JSON.stringify(resultData)).digest('hex')
	setResponseHeader(event, 'ETag', etag)
	setResponseHeader(event, 'Cache-Control', 'no-cache')
	const ifNoneMatch = getRequestHeader(event, 'if-none-match')
	if (ifNoneMatch === etag) { setResponseStatus(event, 304); return '' }

	return resultData
})
