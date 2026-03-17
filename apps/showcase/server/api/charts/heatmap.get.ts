import { type IDataResult, CSessionCache } from '@katlux/providers'
import { createHash } from 'node:crypto'

// HeatMap data: { id, row, column, value }
// Small: 7 days × 24 hours = 168 cells
// Large: 52 weeks × 7 days = 364 cells

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const HOURS = Array.from({ length: 24 }, (_, i) => `${i.toString().padStart(2, '0')}:00`)
const WEEKS = Array.from({ length: 52 }, (_, i) => `W${(i + 1).toString().padStart(2, '0')}`)

function generateHeatmapSmall() {
	const rows: any[] = []
	let id = 1
	for (const row of DAYS) {
		for (const col of HOURS) {
			const hour = parseInt(col)
			// Higher activity during working hours
			const base = (hour >= 9 && hour <= 18) ? 60 : (row === 'Sat' || row === 'Sun') ? 10 : 20
			rows.push({ id: id++, row, column: col, value: Math.round(base + Math.random() * 40) })
		}
	}
	return rows
}

function generateHeatmapLarge() {
	const rows: any[] = []
	let id = 1
	for (const week of WEEKS) {
		for (const day of DAYS) {
			const isWeekend = day === 'Sat' || day === 'Sun'
			rows.push({ id: id++, row: week, column: day, value: Math.round((isWeekend ? 20 : 80) + Math.random() * 60) })
		}
	}
	return rows
}

const SMALL_DATA = generateHeatmapSmall()  // 168 cells
const LARGE_DATA = generateHeatmapLarge()  // 364 cells

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const size = query.size === 'large' ? 'large' : 'small'
	const cacheKey = `/api/charts/heatmap?size=${size}`
	const cacheProvider = CSessionCache.getInstance()

	let resultData: IDataResult | null = null
	if (cacheProvider) resultData = await cacheProvider.get(cacheKey, event) as IDataResult | null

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
