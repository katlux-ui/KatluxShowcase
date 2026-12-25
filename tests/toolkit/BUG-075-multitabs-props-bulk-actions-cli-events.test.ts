import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref, nextTick } from 'vue'
import { EventEmitter } from 'events'
import MultiTabs from '#toolkit/components/KMultiTabs/MultiTabs.global.vue'
import KMultiTabs from '#toolkit/components/KMultiTabs/KMultiTabs.global.vue'
import { getApplicableRows } from '#toolkit/components/KBulkActions/KBulkActions.logic'
import { resolveMcpCommand, runCli } from '../../packages/katlux-toolkit/bin/cli.mjs'
import KDataIterator from '#toolkit/components/KDatatable/KDataIterator.global.vue'
import KDatePicker from '#toolkit/components/KDatePicker/KDatePicker.global.vue'
import KTreePicker from '#toolkit/components/KTreePicker/KTreePicker.global.vue'
import KTree from '#toolkit/components/KTree/KTree.global.vue'
import KGantt from '#toolkit/components/KGantt/KGantt.global.vue'
import { clearDeprecationWarnings } from '#toolkit/utils/deprecation'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'
import type { IKDatatableAction } from '#providers/types'

describe('BUG-075: MultiTabs Props, KBulkActions Minification, Windows CLI & Event Aliases', () => {
	beforeEach(() => {
		clearDeprecationWarnings()
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	describe('1. <MultiTabs> prop forwarding ($props + $attrs)', () => {
		const multiTabsGlobal = {
			components: {
				KMultiTabs
			},
			stubs: {
				KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
				KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
				KTabItem: {
					props: ['title', 'isOpen'],
					template: '<div class="k-tab-item-stub" :data-title="title" :data-open="String(isOpen)"><slot /></div>'
				}
			}
		}

		it('forwards modelValue and undeclared attrs (such as tabs) to <KMultiTabs> and syncs v-model updates', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => { })
			const tabList = [
				{ id: 'tab-1', title: 'Overview', isOpen: true },
				{ id: 'tab-2', title: 'Settings', isOpen: false }
			]
			const activeGroups = [
				{ id: 'main', tabs: tabList }
			]

			const Harness = defineComponent({
				components: { MultiTabs },
				setup() {
					const active = ref(activeGroups)
					const tabsProp = ref(tabList)
					const mtRef = ref<any>(null)
					return { active, tabsProp, mtRef }
				},
				template: `<MultiTabs ref="mtRef" v-model="active" :tabs="tabsProp" data-testid="legacy-multitabs" />`
			})

			const wrapper = mount(Harness, { global: multiTabsGlobal })
			await nextTick()

			const kMultiTabs = wrapper.findComponent(KMultiTabs)
			expect(kMultiTabs.exists()).toBe(true)
			expect(kMultiTabs.props('modelValue')).toEqual(activeGroups)
			expect(kMultiTabs.attributes('data-testid')).toBe('legacy-multitabs')
			expect((kMultiTabs.vm.$attrs as any).tabs).toEqual(tabList)

			const renderedTabs = wrapper.findAll('.k-tab-item-stub')
			expect(renderedTabs.length).toBe(2)
			expect(renderedTabs[0].attributes('data-title')).toBe('Overview')
			expect(renderedTabs[1].attributes('data-title')).toBe('Settings')

			// Mutating via exposed addTab emits update:modelValue back through MultiTabs
			wrapper.vm.mtRef.addTab({ id: 'tab-3', title: 'Logs' }, 'main')
			await nextTick()
			expect(wrapper.vm.active[0].tabs.length).toBe(3)
			expect(wrapper.vm.active[0].tabs[2].title).toBe('Logs')
			expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('<MultiTabs> is deprecated'))
		})

		it('renders empty state cleanly when no modelValue is provided', async () => {
			vi.spyOn(console, 'warn').mockImplementation(() => { })
			const wrapper = mount(MultiTabs, { global: multiTabsGlobal })
			await nextTick()

			expect(wrapper.find('.k-multi-tabs-empty').exists()).toBe(true)
			expect(wrapper.findAll('.k-tab-item-stub').length).toBe(0)
		})
	})

	describe('2. KBulkActions minification-safe predicate detection (no fn.toString())', () => {
		const rows = [
			{ id: 1, name: 'Alice', active: true },
			{ id: 2, name: 'Bob', active: false }
		]

		it('handles minified bulk predicate (a => a.length > 0) as a bulk predicate', () => {
			const action: IKDatatableAction = {
				label: 'Delete Selected',
				action: vi.fn(),
				visible: (a: any) => a.length > 0
			}

			const applicable = getApplicableRows(action, rows, false)
			expect(applicable).toEqual(rows)
		})

		it('handles minified Array.isArray bulk predicate (a => Array.isArray(a) && a.length > 1)', () => {
			const action: IKDatatableAction = {
				label: 'Compare',
				action: vi.fn(),
				visible: (a: any) => Array.isArray(a) && a.length > 1
			}

			expect(getApplicableRows(action, [rows[0]], false)).toEqual([])
			expect(getApplicableRows(action, rows, false)).toEqual(rows)
		})

		it('handles minified per-row predicate (a => a.active === true) and nested property access (a => a.name.toLowerCase()) by filtering individual rows', () => {
			const activeAction: IKDatatableAction = {
				label: 'Deactivate',
				action: vi.fn(),
				visible: (a: any) => a.active === true
			}
			expect(getApplicableRows(activeAction, rows, false)).toEqual([rows[0]])

			const nestedAction: IKDatatableAction = {
				label: 'Only Alice',
				action: vi.fn(),
				visible: (a: any) => a.name.toLowerCase() === 'alice'
			}
			expect(getApplicableRows(nestedAction, rows, false)).toEqual([rows[0]])
		})

		it('handles Array.prototype methods (some) and constant predicates without needing extra action props', () => {
			const someAction: IKDatatableAction = {
				label: 'Has Active',
				action: vi.fn(),
				visible: (a: any) => a.some((r: any) => r.active)
			}
			expect(getApplicableRows(someAction, rows, false)).toEqual(rows)
			expect(getApplicableRows(someAction, [rows[1]], false)).toEqual([])

			const alwaysTrueAction: IKDatatableAction = {
				label: 'Always True',
				action: vi.fn(),
				visible: () => true
			}
			expect(getApplicableRows(alwaysTrueAction, rows, false)).toEqual(rows)

			const alwaysFalseAction: IKDatatableAction = {
				label: 'Always False',
				action: vi.fn(),
				visible: () => false
			}
			expect(getApplicableRows(alwaysFalseAction, rows, false)).toEqual([])
		})
	})

	describe('3. Windows CLI spawn shell: true handling (resolveMcpCommand & runCli)', () => {
		it('resolves shell: true and npx.cmd on Windows (win32) and invokes spawn with shell: true', () => {
			const resolved = resolveMcpCommand(process.cwd(), ['--stats'], 'win32')
			expect(resolved.command).toBe('npx.cmd')
			expect(resolved.shell).toBe(true)
			expect(resolved.args[0]).toBe('-y')
			expect(resolved.args[1]).toBe('-p')
			expect(resolved.args[2]).toMatch(/^@katlux\/mcp-core@/)
			expect(resolved.args[3]).toBe('-p')
			expect(resolved.args[4]).toMatch(/^@katlux\/mcp-helper@/)
			expect(resolved.args[5]).toBe('-p')
			expect(resolved.args[6]).toMatch(/^@katlux\/mcp-workflow@/)
			expect(resolved.args[resolved.args.length - 1]).toBe('--stats')

			const fakeChild = new EventEmitter()
			const spawnMock = vi.fn().mockReturnValue(fakeChild)
			const res = runCli(['mcp', '--stats'], { spawnFn: spawnMock as any, platform: 'win32' })

			expect(res?.status).toBe('spawned')
			expect(spawnMock).toHaveBeenCalledWith(
				'npx.cmd',
				expect.arrayContaining(['-y', '--stats']),
				{ stdio: 'inherit', shell: true }
			)
		})

		it('resolves shell: false and npx on non-Windows platforms (linux)', () => {
			const resolved = resolveMcpCommand(process.cwd(), ['--json'], 'linux')
			expect(resolved.command).toBe('npx')
			expect(resolved.shell).toBe(false)

			const fakeChild = new EventEmitter()
			const spawnMock = vi.fn().mockReturnValue(fakeChild)
			const res = runCli(['mcp', '--json'], { spawnFn: spawnMock as any, platform: 'linux' })

			expect(res?.status).toBe('spawned')
			expect(spawnMock).toHaveBeenCalledWith(
				'npx',
				expect.arrayContaining(['-y', '--json']),
				{ stdio: 'inherit', shell: false }
			)
		})
	})

	describe('4. Canonical Event Emission (Legacy Event Aliases Removed)', () => {
		it('KDataIterator emits only canonical update:* events once without legacy aliases or warnings', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => { })
			const dp = new CFlatClientDataProvider({ pageSize: 2 })
			await dp.setData([
				{ id: 1, name: 'Item 1' },
				{ id: 2, name: 'Item 2' },
				{ id: 3, name: 'Item 3' },
				{ id: 4, name: 'Item 4' }
			])

			const pageChangeSpy = vi.fn()
			const canonicalPageSpy = vi.fn()
			const wrapper = mount(KDataIterator, {
				props: {
					dataProvider: dp,
					search: '',
					'onUpdate:currentPage': canonicalPageSpy,
					'onPage-change': pageChangeSpy
				},
				global: {
					stubs: {
						KLoader: { template: '<div />' },
						KGrid: { template: '<div><slot /></div>' },
						KBulkActions: { template: '<div />' },
						KPagination: {
							template: '<div><button class="next-page" @click="$emit(\'update:currentPage\', 2)" /><button class="resize-page" @click="$emit(\'update:pageSize\', 3)" /></div>'
						}
					}
				}
			})

			await nextTick()
			await wrapper.find('.next-page').trigger('click')
			await nextTick()

			expect(canonicalPageSpy).toHaveBeenCalledTimes(1)
			expect(canonicalPageSpy).toHaveBeenCalledWith(2)
			expect(wrapper.emitted('update:currentPage')).toEqual([[2]])
			expect(wrapper.emitted('update:page')).toBeUndefined()
			expect(wrapper.emitted('page-change')).toBeUndefined()
			expect(pageChangeSpy).not.toHaveBeenCalled()

			// Verify canonical update:search and update:pageSize without legacy aliases or duplicate emits
			await wrapper.setProps({ search: 'Item' })
			await nextTick()
			expect(wrapper.emitted('update:search')).toEqual([['Item']])
			expect(wrapper.emitted('search-change')).toBeUndefined()

			await wrapper.find('.resize-page').trigger('click')
			await nextTick()
			expect(wrapper.emitted('update:pageSize')).toEqual([[3]])
			expect(wrapper.emitted('update:itemsPerPage')).toBeUndefined()

			dp.setPageSize(4)
			await nextTick()
			expect(wrapper.emitted('update:pageSize')).toEqual([[3], [4]])
			expect(wrapper.emitted('update:itemsPerPage')).toBeUndefined()
			expect(warnSpy).not.toHaveBeenCalled()
		})

		it('KDatePicker emits only update:modelValue and update:day without legacy change event or warning', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => { })
			const changeSpy = vi.fn()
			const selectedDate = new Date(2026, 4, 15)

			const wrapper = mount(KDatePicker, {
				props: {
					modelValue: '',
					onChange: changeSpy
				},
				global: {
					stubs: {
						KMaskTextbox: { template: '<input class="k-mask-stub" />' },
						KDropdown: { template: '<div class="k-dropdown-stub"><slot /></div>' },
						KCalendar: {
							emits: ['dayClicked'],
							template: '<button class="pick-day" @click="$emit(\'dayClicked\', new Date(2026, 4, 15))" />'
						}
					}
				}
			})

			await wrapper.find('.pick-day').trigger('click')
			await nextTick()

			expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([selectedDate])
			expect(wrapper.emitted('change')).toBeUndefined()
			expect(changeSpy).not.toHaveBeenCalled()
			expect(warnSpy).not.toHaveBeenCalled()
		})

		it('KTreePicker emits only update:modelValue once without legacy change or scroll-state-change events', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => { })
			const changeSpy = vi.fn()
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData([{ id: 1, parentId: null, name: 'Root Node' }])

			const wrapper = mount(KTreePicker, {
				props: {
					dataProvider: dp,
					labelField: 'name',
					isOptionsOpen: true,
					onChange: changeSpy
				},
				global: {
					components: { KTree },
					stubs: {
						KCombobox: { template: '<div><slot /></div>' },
						KTextbox: { template: '<input />' },
						KLoader: { template: '<div />' },
						KCheckbox: { template: '<input type="checkbox" />' },
						KIcon: { template: '<i />' }
					}
				}
			})

			await nextTick()
			await wrapper.find('.node-label').trigger('click')
			await nextTick()

			expect(wrapper.emitted('update:modelValue')).toEqual([[1]])
			expect(wrapper.emitted('change')).toBeUndefined()
			expect(wrapper.emitted('scroll-state-change')).toBeUndefined()
			expect(changeSpy).not.toHaveBeenCalled()
			expect(warnSpy).not.toHaveBeenCalled()
		})

		it('KGantt emits only update:task without legacy task-change event or warning', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => { })
			const taskChangeSpy = vi.fn()
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			await dp.setData([
				{ id: 1, title: 'Row 1', tasks: [{ id: 't1', title: 'Task 1', startDate: '2026-01-01', endDate: '2026-01-05' }] }
			])

			const payload = { task: { id: 't1', title: 'Task 1' }, sourceRow: { id: 1 } }
			const wrapper = mount(KGantt, {
				props: {
					dataProvider: dp,
					columns: [{ field: 'title', header: 'Title' }],
					'onTask-change': taskChangeSpy
				},
				global: {
					stubs: {
						KGantt: false,
						KTreeView: {
							emits: ['update:task'],
							template: '<div class="gantt-preset-stub" @click="$emit(\'update:task\', payload)" />',
							data() { return { payload } }
						},
						KCheckbox: { template: '<input type="checkbox" />' },
						KDatatable: { template: '<div />' },
						KBulkActions: { template: '<div />' },
						KGrid: { template: '<div><slot /></div>' },
						KButton: { template: '<button><slot /></button>' },
						KIcon: { template: '<i />' }
					}
				}
			})

			// Emit update:task from the resolved preset component
			const presetComp = wrapper.findComponent({ name: 'KGantt' })
			presetComp.vm.$emit('update:task', payload)
			await nextTick()

			expect(wrapper.emitted('update:task')).toEqual([[payload]])
			expect(wrapper.emitted('task-change')).toBeUndefined()
			expect(taskChangeSpy).not.toHaveBeenCalled()
			expect(warnSpy).not.toHaveBeenCalled()
		})
	})
})
