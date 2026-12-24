import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick, h } from 'vue'
import KAreaChart from '#block-charts/components/KAreaChart/KAreaChart.vue'
import KBarChart from '#block-charts/components/KBarChart/KBarChart.vue'
import KHeatMap from '#block-charts/components/KHeatMap/KHeatMap.vue'
import KLineChart from '#block-charts/components/KLineChart/KLineChart.vue'
import KPieChart from '#block-charts/components/KPieChart/KPieChart.vue'
import KScatterChart from '#block-charts/components/KScatterChart/KScatterChart.vue'

interface IChartEntry {
	name: string
	component: any
	props: Record<string, unknown>
}

const CHART_COMPONENTS: IChartEntry[] = [
	{
		name: 'KAreaChart',
		component: KAreaChart,
		props: { xField: 'x', yField: 'y', seriesField: 'series', animated: false }
	},
	{
		name: 'KBarChart',
		component: KBarChart,
		props: { categoryField: 'x', valueField: 'y', groupField: 'series', animated: false }
	},
	{
		name: 'KHeatMap',
		component: KHeatMap,
		props: { rowField: 'x', columnField: 'series', valueField: 'y' }
	},
	{
		name: 'KLineChart',
		component: KLineChart,
		props: { xField: 'x', yField: 'y', seriesField: 'series', animated: false }
	},
	{
		name: 'KPieChart',
		component: KPieChart,
		props: { labelField: 'x', valueField: 'y', animated: false }
	},
	{
		name: 'KScatterChart',
		component: KScatterChart,
		props: { xField: 'x', yField: 'y', seriesField: 'series', animated: false }
	}
]

const SAMPLE_ALL_ROWS = [
	{ x: 'A', y: 10, series: 'S1' },
	{ x: 'B', y: 25, series: 'S1' },
	{ x: 'C', y: 40, series: 'S1' }
]

const SAMPLE_PAGE_ROWS = [
	{ x: 'A', y: 10, series: 'S1' }
]

const flushPromises = async () => {
	await Promise.resolve()
	await Promise.resolve()
	await nextTick()
}

const wrappers: VueWrapper[] = []

afterEach(() => {
	while (wrappers.length > 0) {
		wrappers.pop()?.unmount()
	}
	vi.restoreAllMocks()
})

describe.each(CHART_COMPONENTS)('$name — DataProvider fetchAll & error surfacing', ({ component, props }) => {
	it('calls provider.fetchAll() by default and opts out when fetchAll is false', async () => {
		const fetchAllDefault = vi.fn().mockResolvedValue(SAMPLE_ALL_ROWS)
		const defaultProvider: any = {
			pageData: SAMPLE_PAGE_ROWS,
			_allData: SAMPLE_ALL_ROWS,
			loading: false,
			initialLoad: false,
			subscribe: () => () => {},
			fetchAll: fetchAllDefault
		}

		const wDefault = mount(component, {
			props: { ...props, dataProvider: defaultProvider }
		})
		wrappers.push(wDefault)
		await flushPromises()
		expect(fetchAllDefault).toHaveBeenCalledTimes(1)

		const fetchAllOptOut = vi.fn().mockResolvedValue(SAMPLE_ALL_ROWS)
		const optOutProvider: any = {
			pageData: SAMPLE_PAGE_ROWS,
			_allData: [],
			loading: false,
			initialLoad: false,
			subscribe: () => () => {},
			fetchAll: fetchAllOptOut
		}

		const wOptOut = mount(component, {
			props: { ...props, dataProvider: optOutProvider, fetchAll: false }
		})
		wrappers.push(wOptOut)
		await flushPromises()
		expect(fetchAllOptOut).not.toHaveBeenCalled()
		expect(wOptOut.find('.k-chart-wrapper').exists()).toBe(true)
	})

	it('reactively toggles fetchAll from false to true and cancels in-flight fetchAll on true to false', async () => {
		const signals: AbortSignal[] = []
		let listener: (() => void) | null = null
		const mockProvider: any = {
			pageData: SAMPLE_PAGE_ROWS,
			_allData: [],
			loading: false,
			initialLoad: false,
			subscribe: (cb: () => void) => {
				listener = cb
				return () => { listener = null }
			},
			fetchAll: vi.fn().mockImplementation((opts?: { signal?: AbortSignal }) => {
				if (opts?.signal) signals.push(opts.signal)
				return new Promise((_resolve, reject) => {
					opts?.signal?.addEventListener('abort', () => {
						reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
					})
				})
			})
		}

		const wrapper = mount(component, {
			props: { ...props, dataProvider: mockProvider, fetchAll: false }
		})
		wrappers.push(wrapper)
		await flushPromises()
		expect(mockProvider.fetchAll).not.toHaveBeenCalled()

		// Toggle prop to true -> initiates fetchAll
		await wrapper.setProps({ fetchAll: true })
		await flushPromises()
		expect(mockProvider.fetchAll).toHaveBeenCalledTimes(1)
		expect(signals[0]?.aborted).toBe(false)

		// Toggle prop back to false while request is pending -> aborts in-flight fetchAll without error state
		await wrapper.setProps({ fetchAll: false })
		await flushPromises()
		expect(signals[0]?.aborted).toBe(true)
		expect(wrapper.find('.k-chart-error').exists()).toBe(false)
		expect(listener).toBeTypeOf('function')
	})

	it('surfaces fetchAll errors via UI and error emit, and recovers cleanly on Retry click', async () => {
		let shouldFail = true
		let listener: (() => void) | null = null
		const mockProvider: any = {
			pageData: [],
			_allData: [],
			loading: false,
			initialLoad: false,
			subscribe: (cb: () => void) => {
				listener = cb
				return () => { listener = null }
			},
			fetchAll: vi.fn().mockImplementation(async () => {
				if (shouldFail) {
					throw new Error('Chart query failed')
				}
				mockProvider._allData = SAMPLE_ALL_ROWS
				listener?.()
				return SAMPLE_ALL_ROWS
			})
		}

		const wrapper = mount(component, {
			props: { ...props, dataProvider: mockProvider }
		})
		wrappers.push(wrapper)
		await flushPromises()

		expect(wrapper.emitted('error')).toEqual([['Chart query failed']])
		const errorBox = wrapper.find('.k-chart-error[role="alert"]')
		expect(errorBox.exists()).toBe(true)
		expect(errorBox.text()).toContain('Chart query failed')
		expect((wrapper.find('canvas').element as HTMLElement).style.display).toBe('none')

		// Pointer move during error fallback must not emit hover-point or show tooltip
		await wrapper.trigger('mousemove', { clientX: 50, clientY: 50 })
		expect(wrapper.emitted('hover-point')).toBeUndefined()
		expect(wrapper.find('.k-chart-tooltip').exists()).toBe(false)

		// Click Retry button -> calls reload(), clears error, and renders canvas again
		shouldFail = false
		await errorBox.find('button').trigger('click')
		await flushPromises()

		expect(mockProvider.fetchAll).toHaveBeenCalledTimes(2)
		expect(wrapper.emitted('error')).toEqual([['Chart query failed'], [null]])
		expect(wrapper.find('.k-chart-error').exists()).toBe(false)
		expect((wrapper.find('canvas').element as HTMLElement).style.display).not.toBe('none')
	})

	it('supports custom #error slot with error message and reload action', async () => {
		let shouldFail = true
		const mockProvider: any = {
			pageData: [],
			_allData: [],
			loading: false,
			initialLoad: false,
			subscribe: () => () => {},
			fetchAll: vi.fn().mockImplementation(async () => {
				if (shouldFail) throw new Error('Custom slot failure')
				mockProvider._allData = SAMPLE_ALL_ROWS
				return SAMPLE_ALL_ROWS
			})
		}

		const wrapper = mount(component, {
			props: { ...props, dataProvider: mockProvider },
			slots: {
				error: ({ error, reload }: { error: string; reload: () => Promise<void> }) =>
					h('div', { class: 'custom-chart-error' }, [
						h('span', { class: 'custom-msg' }, error),
						h('button', { class: 'custom-retry', onClick: () => reload() }, 'Reload Now')
					])
			}
		})
		wrappers.push(wrapper)
		await flushPromises()

		expect(wrapper.find('.custom-chart-error .custom-msg').text()).toBe('Custom slot failure')
		shouldFail = false
		await wrapper.find('.custom-retry').trigger('click')
		await flushPromises()

		expect(wrapper.find('.custom-chart-error').exists()).toBe(false)
		expect(wrapper.emitted('error')?.at(-1)).toEqual([null])
	})

	it('propagates non-fetchAll provider.error updates (alert UI, emit, hidden canvas) and recovers on Retry', async () => {
		let listener: (() => void) | null = null
		const mockProvider: any = {
			pageData: SAMPLE_PAGE_ROWS,
			loading: false,
			initialLoad: false,
			error: null,
			subscribe: (cb: () => void) => {
				listener = cb
				return () => { listener = null }
			},
			refresh: vi.fn().mockImplementation(async () => {
				mockProvider.error = null
				mockProvider.pageData = SAMPLE_ALL_ROWS
				listener?.()
			})
		}

		const wrapper = mount(component, {
			props: { ...props, dataProvider: mockProvider }
		})
		wrappers.push(wrapper)
		await flushPromises()

		expect(wrapper.find('.k-chart-error').exists()).toBe(false)
		expect((wrapper.find('canvas').element as HTMLElement).style.display).not.toBe('none')

		// Simulate reactive provider.error mutation without fetchAll
		mockProvider.error = new Error('Provider load failed')
		listener?.()
		await flushPromises()

		expect(wrapper.emitted('error')).toEqual([['Provider load failed']])
		const errorBox = wrapper.find('.k-chart-error[role="alert"]')
		expect(errorBox.exists()).toBe(true)
		expect(errorBox.text()).toContain('Provider load failed')
		expect((wrapper.find('canvas').element as HTMLElement).style.display).toBe('none')

		// Pointer move during error fallback must not emit hover-point or show tooltip
		await wrapper.trigger('mousemove', { clientX: 50, clientY: 50 })
		expect(wrapper.emitted('hover-point')).toBeUndefined()
		expect(wrapper.find('.k-chart-tooltip').exists()).toBe(false)

		// Click Retry button -> calls refresh(), clears provider.error, and restores canvas
		await errorBox.find('button').trigger('click')
		await flushPromises()

		expect(mockProvider.refresh).toHaveBeenCalledTimes(1)
		expect(wrapper.emitted('error')).toEqual([['Provider load failed'], [null]])
		expect(wrapper.find('.k-chart-error').exists()).toBe(false)
		expect((wrapper.find('canvas').element as HTMLElement).style.display).not.toBe('none')
	})
})
