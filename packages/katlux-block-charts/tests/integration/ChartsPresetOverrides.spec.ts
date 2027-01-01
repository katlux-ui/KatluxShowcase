import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import * as appMock from '#app'
import { setKatluxBridge, resetStandaloneKatluxState } from '#toolkit/composables/useKatluxContext'
import {
	registerPresetComponents,
	clearPresetComponentCache
} from '#toolkit/composables/usePresetComponent'
import KAreaChart from '#block-charts/components/KAreaChart/KAreaChart.global.vue'
import KBarChart from '#block-charts/components/KBarChart/KBarChart.global.vue'
import KHeatMap from '#block-charts/components/KHeatMap/KHeatMap.global.vue'
import KLineChart from '#block-charts/components/KLineChart/KLineChart.global.vue'
import KPieChart from '#block-charts/components/KPieChart/KPieChart.global.vue'
import KScatterChart from '#block-charts/components/KScatterChart/KScatterChart.global.vue'
import { charts } from '../../src/vue'

interface IWrapperEntry {
	name: string
	component: any
	zoomable: boolean
}

const CHART_WRAPPERS: IWrapperEntry[] = [
	{ name: 'KAreaChart', component: KAreaChart, zoomable: true },
	{ name: 'KBarChart', component: KBarChart, zoomable: true },
	{ name: 'KHeatMap', component: KHeatMap, zoomable: false },
	{ name: 'KLineChart', component: KLineChart, zoomable: true },
	{ name: 'KPieChart', component: KPieChart, zoomable: false },
	{ name: 'KScatterChart', component: KScatterChart, zoomable: true }
]

function setActivePreset(preset: string | string[]) {
	vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
		katluxToolkit: {
			activePreset: preset
		}
	} as any)
}

function createOverrideChart(name: string, zoomable: boolean) {
	const spies = {
		reload: vi.fn(),
		exportPng: vi.fn(),
		exportSvg: vi.fn(),
		zoomIn: vi.fn(),
		zoomOut: vi.fn(),
		resetZoom: vi.fn()
	}

	const component = defineComponent({
		name: `Custom${name}`,
		props: {
			xAxisTitle: { type: String, default: '' },
			title: { type: String, default: '' },
			showLegend: { type: Boolean, default: true }
		},
		emits: ['click-point', 'hover-point', 'zoom-change', 'pan-change', 'error'],
		setup(props, { emit, slots, expose }) {
			expose(
				zoomable
					? {
						reload: spies.reload,
						exportPng: spies.exportPng,
						exportSvg: spies.exportSvg,
						zoomIn: spies.zoomIn,
						zoomOut: spies.zoomOut,
						resetZoom: spies.resetZoom
					}
					: {
						reload: spies.reload,
						exportPng: spies.exportPng,
						exportSvg: spies.exportSvg
					}
			)

			return () =>
				h('div', { class: `custom-${name.toLowerCase()}`, 'data-show-legend': String(props.showLegend) }, [
					h('span', { class: 'override-label' }, props.xAxisTitle || props.title || name),
					slots.tooltip?.({ item: { x: 1, y: 2 }, index: 0 }),
					slots.error?.({ error: 'boom', reload: spies.reload }),
					h('button', {
						class: 'emit-click',
						onClick: () => emit('click-point', { x: 1, y: 2 }, 0)
					}),
					h('button', {
						class: 'emit-hover',
						onClick: () => emit('hover-point', { x: 1, y: 2 }, 0)
					}),
					h('button', {
						class: 'emit-error',
						onClick: () => emit('error', 'boom')
					}),
					...(zoomable
						? [
							h('button', {
								class: 'emit-zoom',
								onClick: () => emit('zoom-change', 2)
							}),
							h('button', {
								class: 'emit-pan',
								onClick: () => emit('pan-change', { x: 10, y: 5 })
							})
						]
						: [])
				])
		}
	})

	return { component, spies }
}

describe('ChartBlockPresetOverrides', () => {
	enableAutoUnmount(afterEach)

	beforeEach(() => {
		clearPresetComponentCache()
		setKatluxBridge(null)
		resetStandaloneKatluxState()
		vi.restoreAllMocks()
		setKatluxBridge({
			useAppConfig: () => appMock.useAppConfig() as any,
			useState: ((key?: string, init?: () => any) => appMock.useState(key || '', init)) as any
		})
	})

	it('exports preset-overridable global wrappers from standalone vue descriptor', () => {
		const block = charts()
		expect(block.name).toBe('block-charts')
		expect(block.components?.KAreaChart).toBe(KAreaChart)
		expect(block.components?.KBarChart).toBe(KBarChart)
		expect(block.components?.KHeatMap).toBe(KHeatMap)
		expect(block.components?.KLineChart).toBe(KLineChart)
		expect(block.components?.KPieChart).toBe(KPieChart)
		expect(block.components?.KScatterChart).toBe(KScatterChart)
	})

	for (const entry of CHART_WRAPPERS) {
		it(`renders default ${entry.name} when activePreset is default or lacks an override`, () => {
			setActivePreset('default')
			const wrapper = mount(entry.component)
			expect(wrapper.find('.k-chart-wrapper').exists()).toBe(true)
			expect(wrapper.find(`.custom-${entry.name.toLowerCase()}`).exists()).toBe(false)

			setActivePreset('unregistered-preset')
			const fallbackWrapper = mount(entry.component)
			expect(fallbackWrapper.find('.k-chart-wrapper').exists()).toBe(true)
		})

		it(`overrides ${entry.name} via registerPresetComponents and forwards props, emits, slots, and exposed methods`, async () => {
			const { component: override, spies } = createOverrideChart(entry.name, entry.zoomable)
			registerPresetComponents('custom-charts', {
				[`./components/${entry.name}/${entry.name}.vue`]: override
			})
			setActivePreset('custom-charts')

			const wrapper = mount(entry.component, {
				props: entry.name === 'KPieChart'
					? { title: 'Revenue Share', showLegend: false }
					: { xAxisTitle: 'Time', showLegend: false },
				slots: {
					tooltip: ({ item }: { item: { x: number; y: number } }) => h('span', { class: 'slot-tooltip' }, `${item.x}:${item.y}`),
					error: ({ error }: { error: string }) => h('span', { class: 'slot-error' }, error)
				}
			})

			const root = wrapper.find(`.custom-${entry.name.toLowerCase()}`)
			expect(root.exists()).toBe(true)
			expect(root.attributes('data-show-legend')).toBe('false')
			expect(wrapper.find('.override-label').text()).toBe(entry.name === 'KPieChart' ? 'Revenue Share' : 'Time')
			expect(wrapper.find('.slot-tooltip').text()).toBe('1:2')
			expect(wrapper.find('.slot-error').text()).toBe('boom')

			await wrapper.find('.emit-click').trigger('click')
			await wrapper.find('.emit-hover').trigger('click')
			await wrapper.find('.emit-error').trigger('click')
			expect(wrapper.emitted('click-point')?.[0]).toEqual([{ x: 1, y: 2 }, 0])
			expect(wrapper.emitted('hover-point')?.[0]).toEqual([{ x: 1, y: 2 }, 0])
			expect(wrapper.emitted('error')?.[0]).toEqual(['boom'])

			const vm = wrapper.vm as unknown as Record<string, () => void>
			vm.reload()
			vm.exportPng()
			vm.exportSvg()
			expect(spies.reload).toHaveBeenCalledTimes(1)
			expect(spies.exportPng).toHaveBeenCalledTimes(1)
			expect(spies.exportSvg).toHaveBeenCalledTimes(1)

			if (entry.zoomable) {
				await wrapper.find('.emit-zoom').trigger('click')
				await wrapper.find('.emit-pan').trigger('click')
				expect(wrapper.emitted('zoom-change')?.[0]).toEqual([2])
				expect(wrapper.emitted('pan-change')?.[0]).toEqual([{ x: 10, y: 5 }])

				vm.zoomIn()
				vm.zoomOut()
				vm.resetZoom()
				expect(spies.zoomIn).toHaveBeenCalledTimes(1)
				expect(spies.zoomOut).toHaveBeenCalledTimes(1)
				expect(spies.resetZoom).toHaveBeenCalledTimes(1)
			}
		})
	}

	it('supports async loader overrides via registerPresetComponents', async () => {
		const AsyncAreaChart = defineComponent({
			name: 'AsyncAreaChart',
			render() {
				return h('div', { class: 'async-area-override' }, 'loaded')
			}
		})

		registerPresetComponents('async-charts', {
			KAreaChart: () => Promise.resolve(AsyncAreaChart)
		})
		setActivePreset('async-charts')

		const wrapper = mount(KAreaChart)
		await flushPromises()
		expect(wrapper.find('.async-area-override').text()).toBe('loaded')
	})
})
