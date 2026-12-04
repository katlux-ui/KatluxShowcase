import { describe, it, expect, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref, nextTick } from 'vue'
import KGantt from '#toolkit/components/KGantt/KGantt.global.vue'
import KTreeView from '#toolkit/components/KTreeView/KTreeView.global.vue'
import KDatatable from '#toolkit/components/KDatatable/KDatatable.global.vue'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'

describe('BUG-041: KGantt drag click suppression scoping', () => {
	const defaultGlobal = {
		components: {
			KTreeView,
			KDatatable
		},
		stubs: {
			KLoader: { template: '<div class="k-loader-stub" />' },
			KCheckbox: { template: '<input type="checkbox" />' },
			KTooltip: { template: '<div><slot /></div>' },
			KButton: { template: '<button><slot /></button>' },
			KIcon: { template: '<i />' },
			KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
			KPagination: { template: '<div class="k-pagination-stub" />' },
			KGrid: { template: '<div><slot /></div>' }
		}
	}

	const TestContainer = defineComponent({
		components: { KGantt },
		props: ['dataProvider', 'columns', 'startDate', 'endDate', 'editable', 'mode'],
		setup() {
			const outsideClicked = ref(false)
			const taskClicked = ref<any>(null)
			const onOutsideClick = () => {
				outsideClicked.value = true
			}
			const onTaskClick = (payload: any) => {
				taskClicked.value = payload
			}
			return { outsideClicked, taskClicked, onOutsideClick, onTaskClick }
		},
		template: `
			<div class="test-wrapper">
				<button class="outside-button" @click="onOutsideClick">Outside Action</button>
				<KGantt
					:dataProvider="dataProvider"
					:columns="columns"
					:startDate="startDate"
					:endDate="endDate"
					:editable="editable"
					:mode="mode"
					@task-click="onTaskClick"
				/>
			</div>
		`
	})

	let wrapper: any = null

	afterEach(() => {
		if (wrapper) {
			wrapper.unmount()
			wrapper = null
		}
	})

	it('does not swallow or intercept clicks on outside elements after a Gantt drag', async () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId'
		})
		dp.setData([
			{
				id: 1,
				resource: 'Resource 1',
				tasks: [
					{ id: 'task-1', title: 'Task 1', startDate: '2026-03-01', endDate: '2026-03-05' },
					{ id: 'task-2', title: 'Task 2', startDate: '2026-03-10', endDate: '2026-03-15' }
				]
			}
		])

		wrapper = mount(TestContainer, {
			props: {
				dataProvider: dp,
				columns: [{ field: 'resource', header: 'Resource' }],
				startDate: '2026-03-01',
				endDate: '2026-03-31',
				editable: true,
				mode: 'date'
			},
			global: defaultGlobal,
			attachTo: document.body
		})

		await wrapper.vm.$nextTick()

		const bars = wrapper.findAll('.gantt-bar')
		expect(bars.length).toBe(2)

		const task1Bar = bars[0]
		const outsideButton = wrapper.find('.outside-button')

		// 1. Initiate drag on task-1
		await task1Bar.trigger('mousedown', { button: 0, clientX: 100, clientY: 100 })

		// 2. Drag task-1 (> 4px)
		window.dispatchEvent(new MouseEvent('mousemove', { clientX: 150, clientY: 100 }))

		// 3. Complete drag
		window.dispatchEvent(new MouseEvent('mouseup', { clientX: 150, clientY: 100 }))

		// 4. Immediately click on an outside element (e.g. navigation or page button)
		expect(wrapper.vm.outsideClicked).toBe(false)
		outsideButton.element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))

		// The click on the outside element MUST NOT be swallowed or intercepted
		expect(wrapper.vm.outsideClicked).toBe(true)
	})

	it('suppresses trailing click on the dragged task bar while allowing clicks on other tasks', async () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId'
		})
		dp.setData([
			{
				id: 1,
				resource: 'Resource 1',
				tasks: [
					{ id: 'task-1', title: 'Task 1', startDate: '2026-03-01', endDate: '2026-03-05' },
					{ id: 'task-2', title: 'Task 2', startDate: '2026-03-10', endDate: '2026-03-15' }
				]
			}
		])

		wrapper = mount(TestContainer, {
			props: {
				dataProvider: dp,
				columns: [{ field: 'resource', header: 'Resource' }],
				startDate: '2026-03-01',
				endDate: '2026-03-31',
				editable: true,
				mode: 'date'
			},
			global: defaultGlobal,
			attachTo: document.body
		})

		await wrapper.vm.$nextTick()

		const bars = wrapper.findAll('.gantt-bar')
		const task1Bar = bars[0]
		const task2Bar = bars[1]

		// 1. Drag task-1
		await task1Bar.trigger('mousedown', { button: 0, clientX: 100, clientY: 100 })
		window.dispatchEvent(new MouseEvent('mousemove', { clientX: 150, clientY: 100 }))
		window.dispatchEvent(new MouseEvent('mouseup', { clientX: 150, clientY: 100 }))

		// 2. Trailing click on task-1 MUST be suppressed
		const task1ClickEvent = new MouseEvent('click', { bubbles: true, cancelable: true })
		task1Bar.element.dispatchEvent(task1ClickEvent)

		expect(task1ClickEvent.defaultPrevented).toBe(true)
		expect(wrapper.vm.taskClicked).toBeNull()

		// 3. Regular click on task-2 should NOT be suppressed
		const task2ClickEvent = new MouseEvent('click', { bubbles: true, cancelable: true })
		task2Bar.element.dispatchEvent(task2ClickEvent)

		expect(task2ClickEvent.defaultPrevented).toBe(false)
		expect(wrapper.vm.taskClicked).toBeTruthy()
		expect(wrapper.vm.taskClicked.task.id).toBe('task-2')
	})

	describe('Keyboard Interaction', () => {
		it('focuses scroll container without triggering task actions and toggles resource hierarchy via Enter and Space', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: false
			})
			dp.setData([
				{
					id: 1,
					parentId: null,
					resource: 'Engineering',
					tasks: [{ id: 't-eng', title: 'Milestone', startDate: '2026-03-01', endDate: '2026-03-05' }]
				},
				{
					id: 2,
					parentId: 1,
					resource: 'Alice',
					tasks: [{ id: 't-alice', title: 'Implementation', startDate: '2026-03-06', endDate: '2026-03-10' }]
				}
			])

			wrapper = mount(KGantt, {
				props: {
					dataProvider: dp,
					columns: [{ field: 'resource', header: 'Resource' }],
					startDate: '2026-03-01',
					endDate: '2026-03-31',
					editable: true,
					mode: 'date'
				},
				global: defaultGlobal,
				attachTo: document.body
			})

			await nextTick()

			const scrollContainer = wrapper.find('.KGantt__scroll-container')
			expect(scrollContainer.exists()).toBe(true)
			expect(scrollContainer.attributes('tabindex')).toBe('0')

			;(scrollContainer.element as HTMLElement).focus()
			expect(document.activeElement).toBe(scrollContainer.element)

			// Keydown on Gantt scroll container does not emit spurious task-click or update:task
			for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ', 'Escape']) {
				await scrollContainer.trigger('keydown', { key })
			}
			expect(wrapper.emitted('task-click')).toBeUndefined()
			expect(wrapper.emitted('update:task')).toBeUndefined()

			// Initially collapsed: only parent task bar is rendered
			expect(wrapper.findAll('.gantt-bar')).toHaveLength(1)

			const toggle = wrapper.find('.tree-toggle')
			expect(toggle.exists()).toBe(true)
			expect(toggle.attributes('aria-expanded')).toBe('false')

			// Enter expands parent resource row, revealing child resource and its Gantt bar
			await toggle.trigger('keydown', { key: 'Enter' })
			await nextTick()
			expect(wrapper.find('.tree-toggle').attributes('aria-expanded')).toBe('true')
			expect(wrapper.findAll('.gantt-bar')).toHaveLength(2)

			// Space collapses parent resource row again
			await wrapper.find('.tree-toggle').trigger('keydown', { key: ' ' })
			await nextTick()
			expect(wrapper.find('.tree-toggle').attributes('aria-expanded')).toBe('false')
			expect(wrapper.findAll('.gantt-bar')).toHaveLength(1)
		})

		it('navigates virtualized Gantt resource rows with ArrowDown, ArrowUp, PageDown, PageUp, Home, and End', async () => {
			const resources = Array.from({ length: 25 }, (_, i) => ({
				id: i + 1,
				parentId: null,
				resource: `Resource ${i + 1}`,
				tasks: [{ id: `task-${i + 1}`, title: `Task ${i + 1}`, startDate: '2026-03-01', endDate: '2026-03-05' }]
			}))
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 100,
				expandedByDefault: true
			})
			dp.setData(resources)

			wrapper = mount(KGantt, {
				props: {
					dataProvider: dp,
					columns: [{ field: 'resource', header: 'Resource' }],
					startDate: '2026-03-01',
					endDate: '2026-03-31',
					mode: 'date',
					virtualScroll: true,
					itemHeight: 40,
					viewportHeight: 200,
					buffer: 2
				},
				global: defaultGlobal,
				attachTo: document.body
			})

			await nextTick()

			const tableContainer = wrapper.find('.datatable-container')
			expect(tableContainer.exists()).toBe(true)
			expect(tableContainer.attributes('tabindex')).toBe('0')

			await tableContainer.trigger('keydown', { key: 'ArrowDown' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Resource 1')

			await tableContainer.trigger('keydown', { key: 'ArrowDown' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Resource 2')

			await tableContainer.trigger('keydown', { key: 'ArrowUp' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Resource 1')

			await tableContainer.trigger('keydown', { key: 'PageDown' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Resource 6')

			await tableContainer.trigger('keydown', { key: 'PageUp' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Resource 1')

			await tableContainer.trigger('keydown', { key: 'End' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Resource 25')

			await tableContainer.trigger('keydown', { key: 'Home' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Resource 1')
		})
	})
})
