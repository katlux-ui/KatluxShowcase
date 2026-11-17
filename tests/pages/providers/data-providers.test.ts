import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { CAPIFlatServerDataProvider, CAPITreeServerDataProvider, EDataFilterOperator } from '@katlux/providers'
import FlatApiServerSidePage from '~/pages/providers/data/flat-api-server-side.vue'
import TreeApiServerSidePage from '~/pages/providers/data/tree-api-server-side.vue'

// Ensure Nuxt auto-imported globals are available in isolated Vitest runs
;(globalThis as any).CAPIFlatServerDataProvider = CAPIFlatServerDataProvider
;(globalThis as any).CAPITreeServerDataProvider = CAPITreeServerDataProvider
;(globalThis as any).EDataFilterOperator = EDataFilterOperator

const globalStubs = {
	KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
	KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
	ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
	CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
	KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
	KPanel: { template: '<div class="KPanel k-panel-stub"><slot name="header" /><slot /></div>' },
	KLoader: { template: '<span class="k-loader-stub"></span>' },
	KIcon: { template: '<span class="k-icon-stub"></span>' },
	KButton: {
		props: ['disabled', 'type', 'size'],
		emits: ['click'],
		template: '<button :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>'
	},
	KTextbox: {
		props: ['modelValue', 'placeholder', 'showClear'],
		emits: ['update:modelValue'],
		template: '<div class="k-textbox"><input :value="modelValue" :placeholder="placeholder" @input="$emit(\'update:modelValue\', $event.target.value)" /></div>'
	},
	KDatatable: {
		props: ['dataProvider', 'visibleFields', 'columnHeaders', 'urlPageParam'],
		template: '<div class="k-datatable"><table><thead><tr><th v-for="f in visibleFields" :key="f"><slot :name="`header-${f}`" :field="f">{{ columnHeaders?.[f] ?? f }}</slot></th></tr></thead></table></div>'
	},
	KTree: {
		props: ['dataProvider', 'labelField'],
		template: '<div class="KTree" role="tree"><button class="tree-toggle" type="button" @click="dataProvider.toggleNode(1)">Toggle 1</button></div>'
	},
	ClientOnly: { template: '<div class="client-only-stub"><slot /></div>' },
	NuxtLink: { template: '<a><slot /></a>' }
}

describe('/providers/data/* Server-Side Interactive Demos (BUG-091)', () => {
	const fetchMock = vi.fn()

	beforeEach(() => {
		fetchMock.mockReset()
		fetchMock.mockImplementation(async (url: string) => {
			if (url.includes('/api/treeDataList')) {
				return {
					rows: [
						{ id: 1, parentId: null, name: 'Documents', type: 'folder' },
						{ id: 2, parentId: 1, name: 'Resume.pdf', type: 'file' }
					],
					rowCount: 2
				}
			}
			return {
				rows: [
					{ id: 1, name: 'John Doe', email: 'john@example.com' }
				],
				rowCount: 1
			}
		})
		;(globalThis as any).$fetch = fetchMock
	})

	afterEach(() => {
		delete (globalThis as any).$fetch
	})

	it('renders interactive filter, sortable column headers, and query telemetry on flat-api-server-side', async () => {
		const wrapper = mount(FlatApiServerSidePage, {
			global: { stubs: globalStubs }
		})
		await flushPromises()

		expect(wrapper.find('.flat-server-demo-panel').exists()).toBe(true)
		expect(wrapper.find('.telemetry-url').text()).toContain('/api/exampleDataList')

		const input = wrapper.find('.flat-server-demo-panel input')
		await input.setValue('John')
		await flushPromises()

		const nameSortBtn = wrapper.findAll('button.sort-header-btn').find(b => b.text().includes('Name'))
		expect(nameSortBtn).toBeDefined()
		await nameSortBtn!.trigger('click')
		await flushPromises()

		const telemetryText = decodeURIComponent(wrapper.find('.telemetry-url').text())
		expect(telemetryText).toContain('/api/exampleDataList')
		expect(telemetryText).toContain('"field":"name","direction":"desc"')
		expect(telemetryText).toContain('"value":"John"')
	})

	it('renders interactive lazy-loading tree and updates expandedNodes telemetry on tree-api-server-side', async () => {
		const wrapper = mount(TreeApiServerSidePage, {
			global: { stubs: globalStubs }
		})
		await flushPromises()

		expect(wrapper.find('.tree-server-demo-panel').exists()).toBe(true)
		expect(wrapper.find('.telemetry-url').text()).toContain('/api/treeDataList')

		const toggleBtn = wrapper.find('.tree-toggle')
		await toggleBtn.trigger('click')
		await flushPromises()

		const expandedTelemetry = decodeURIComponent(wrapper.find('.telemetry-url').text())
		expect(expandedTelemetry).toContain('expandedNodes=[1]')

		const collapseAllBtn = wrapper.findAll('button').find(b => b.text().includes('Collapse All'))
		expect(collapseAllBtn).toBeDefined()
		await collapseAllBtn!.trigger('click')
		await flushPromises()

		const collapsedTelemetry = decodeURIComponent(wrapper.find('.telemetry-url').text())
		expect(collapsedTelemetry).toContain('expandedNodes=[]')
	})
})

