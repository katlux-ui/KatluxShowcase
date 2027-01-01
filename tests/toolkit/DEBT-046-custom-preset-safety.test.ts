import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { allowExpectedWarnings } from '../setup'
import { defineComponent, ref, nextTick } from 'vue'
import * as appMock from '#app'
import { setKatluxBridge, resetStandaloneKatluxState } from '#toolkit/composables/useKatluxContext'
import {
	registerPresetComponents,
	clearPresetComponentCache
} from '#toolkit/composables/usePresetComponent'
import { clickOutside } from '#toolkit/directives/clickOutside'
import KCombobox from '#toolkit/components/KCombobox/KCombobox.global.vue'
import KDropdown from '#toolkit/components/KDropdown/KDropdown.global.vue'
import KContextMenu from '#toolkit/components/KContextMenu/KContextMenu.global.vue'
import KTooltip from '#toolkit/components/KTooltip/KTooltip.global.vue'
import KModal from '#toolkit/components/KModal/KModal.global.vue'
import KCalendarMonth from '#toolkit/components/KCalendar/KCalendarMonth.global.vue'
import KGantt from '#toolkit/components/KGantt/KGantt.global.vue'
import KTreeView from '#toolkit/components/KTreeView/KTreeView.global.vue'
import KDatatable from '#toolkit/components/KDatatable/KDatatable.global.vue'
import { CFlatClientDataProvider, CTreeClientDataProvider } from '@katlux/providers'

const mountedWrappers: VueWrapper<any>[] = []

function trackMount<T>(wrapper: VueWrapper<T>): VueWrapper<T> {
	mountedWrappers.push(wrapper)
	return wrapper
}

beforeEach(() => {
	clearPresetComponentCache()
	resetStandaloneKatluxState()
	vi.restoreAllMocks()
	setKatluxBridge({
		useAppConfig: () => appMock.useAppConfig() as any
	})
})

afterEach(() => {
	while (mountedWrappers.length > 0) {
		mountedWrappers.pop()?.unmount()
	}
	clearPresetComponentCache()
	setKatluxBridge(null)
	resetStandaloneKatluxState()
	vi.restoreAllMocks()
	document.body.innerHTML = ''
})

describe('DEBT-046: Custom Preset Safety & DOM Boundary Resilience', () => {
	describe('KCombobox with multi-root fragment KGrid and custom nested KTextbox', () => {
		it('focuses custom KTextbox via component contract and restores focus when KGrid is a fragment', async () => {
			allowExpectedWarnings()
			vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
				katluxToolkit: { activePreset: 'custom-frag' }
			} as any)

			// Multi-root fragment KGrid (no single $el!)
			const FragmentGrid = defineComponent({
				name: 'FragmentGrid',
				props: ['classes'],
				template: `
					<div class="frag-main"><slot /></div>
					<span class="frag-tail" aria-hidden="true"></span>
				`
			})

			// Custom KTextbox with deep wrapper and exposed focus() method
			const CustomTextbox = defineComponent({
				name: 'CustomTextbox',
				props: ['text', 'placeholder', 'showClear', 'clear', 'loading', 'type', 'validation', 'validationText'],
				emits: ['update:text'],
				setup(props, { emit, expose }) {
					const innerInput = ref<HTMLInputElement | null>(null)
					expose({ focus: () => innerInput.value?.focus() })
					return { innerInput, emit }
				},
				template: `
					<section class="custom-tb-outer">
						<div class="custom-tb-inner">
							<input
								ref="innerInput"
								class="custom-tb-input"
								:value="text"
								:placeholder="placeholder"
								@input="emit('update:text', $event.target?.value ?? '')"
							/>
						</div>
					</section>
				`
			})

			registerPresetComponents('custom-frag', {
				'./components/KGrid/KGrid.vue': FragmentGrid,
				'./components/KTextbox/KTextbox.vue': CustomTextbox
			})

			const dp = new CFlatClientDataProvider()
			dp.setData([
				{ id: 1, name: 'Alpha' },
				{ id: 2, name: 'Beta' }
			])

			const Host = defineComponent({
				components: { KCombobox },
				setup() {
					const value = ref<any>(null)
					return { value, dp }
				},
				template: `
					<KCombobox
						v-model="value"
						:dataProvider="dp"
						labelField="name"
						valueField="id"
						:searchbox="true"
						:closeOnSelect="true"
						:virtualScroll="false"
					/>
				`
			})

			const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
				cb(0)
				return 1
			})

			const wrapper = trackMount(mount(Host, {
				attachTo: document.body,
				global: {
					directives: { 'click-outside': clickOutside }
				}
			}))

			const trigger = wrapper.find('[role="combobox"]')
			expect(trigger.exists()).toBe(true)

			await trigger.trigger('click')
			await nextTick()
			await nextTick()

			const customInput = document.body.querySelector('.custom-tb-input') as HTMLInputElement | null
			expect(customInput).not.toBeNull()
			expect(document.activeElement).toBe(customInput)

			const betaOption = Array.from(document.body.querySelectorAll('[role="option"]'))
				.find((el) => el.textContent?.includes('Beta')) as HTMLElement | undefined
			expect(betaOption).toBeDefined()

			betaOption!.click()
			await nextTick()
			await nextTick()

			expect((wrapper.vm as any).value).toBe(2)
			expect(document.activeElement).toBe(trigger.element)
			rafSpy.mockRestore()
		})

		it('supports a completely custom KCombobox preset with zero default CSS classes', async () => {
			vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
				katluxToolkit: { activePreset: 'alt-combo' }
			} as any)

			const AltCombobox = defineComponent({
				name: 'AltCombobox',
				props: [
					'isOptionsOpen', 'focusRequestId', 'filteredOptions', 'labelField',
					'placeholder', 'getSelectedContent', 'toggleDropdown', 'selectItem'
				],
				emits: ['update:isOptionsOpen'],
				setup(props, { emit, expose }) {
					const btnRef = ref<HTMLButtonElement | null>(null)
					const isOpenModel = ref(props.isOptionsOpen)
					const focus = () => btnRef.value?.focus()
					expose({ focus })
					return { btnRef, isOpenModel, emit, focus }
				},
				watch: {
					focusRequestId(val: number, prev: number) {
						if (val && val !== prev) {
							this.focus()
						}
					}
				},
				template: `
					<section class="alt-combo-root">
						<button ref="btnRef" type="button" class="alt-trigger" @click.stop="toggleDropdown()">
							{{ getSelectedContent()[0]?.[labelField] || placeholder }}
						</button>
						<KDropdown
							:isOpen="isOptionsOpen"
							@update:isOpen="emit('update:isOptionsOpen', $event)"
							:anchorEl="btnRef"
						>
							<ul class="alt-options">
								<li
									v-for="opt in filteredOptions"
									:key="opt.id"
									class="alt-option"
									@click.stop="selectItem(opt)"
								>{{ opt[labelField] }}</li>
							</ul>
						</KDropdown>
					</section>
				`
			})

			registerPresetComponents('alt-combo', {
				'./components/KCombobox/KCombobox.vue': AltCombobox
			})

			const dp = new CFlatClientDataProvider()
			dp.setData([
				{ id: 'x', name: 'Xylophone' },
				{ id: 'y', name: 'Yak' }
			])

			const Host = defineComponent({
				components: { KCombobox },
				setup() {
					const selected = ref<string | null>(null)
					return { selected, dp }
				},
				template: `<KCombobox v-model="selected" :dataProvider="dp" labelField="name" valueField="id" :closeOnSelect="true" />`
			})

			const wrapper = trackMount(mount(Host, {
				attachTo: document.body,
				global: {
					components: { KDropdown },
					directives: { 'click-outside': clickOutside }
				}
			}))

			const btn = wrapper.find('.alt-trigger')
			await btn.trigger('click')
			await nextTick()
			await nextTick()

			const opt = Array.from(document.body.querySelectorAll('.alt-option'))
				.find((el) => el.textContent?.includes('Yak')) as HTMLElement | undefined
			expect(opt).toBeDefined()

			opt!.click()
			await nextTick()
			await nextTick()

			expect((wrapper.vm as any).selected).toBe('y')
			expect(document.body.querySelector('.alt-options')).toBeNull()
			expect(document.activeElement).toBe(btn.element)
		})
	})

	describe('KDropdown + KModal + clickOutside fragment & portal resilience', () => {
		it('positions against a multi-root fragment anchorEl and ignores clicks inside all fragment roots', async () => {
			const FragmentAnchor = defineComponent({
				name: 'FragmentAnchor',
				template: `
					<button class="frag-root-1" type="button">Root 1</button>
					<span class="frag-root-2">Root 2</span>
				`
			})

			const Host = defineComponent({
				components: { FragmentAnchor, KDropdown },
				setup() {
					const anchorRef = ref<any>(null)
					const isOpen = ref(false)
					return { anchorRef, isOpen }
				},
				template: `
					<div>
						<FragmentAnchor ref="anchorRef" />
						<button class="outside-btn" type="button">Outside</button>
						<KDropdown v-model:isOpen="isOpen" :anchorEl="anchorRef">
							<div class="frag-dropdown-body">Dropdown Content</div>
						</KDropdown>
					</div>
				`
			})

			const wrapper = trackMount(mount(Host, {
				attachTo: document.body,
				global: {
					directives: { 'click-outside': clickOutside }
				}
			}))

			const firstRoot = wrapper.find('.frag-root-1').element as HTMLElement
			vi.spyOn(firstRoot, 'getBoundingClientRect').mockReturnValue({
				top: 20, left: 30, right: 150, bottom: 50, width: 120, height: 30, x: 30, y: 20, toJSON: () => ({})
			})

			;(wrapper.vm as any).isOpen = true
			await nextTick()
			await nextTick()
			await nextTick()

			expect(document.body.querySelector('.frag-dropdown-body')).not.toBeNull()

			// Clicking second root element of the fragment anchor must NOT close the dropdown
			const secondRoot = wrapper.find('.frag-root-2').element as HTMLElement
			secondRoot.dispatchEvent(new MouseEvent('click', { bubbles: true }))
			await nextTick()
			expect((wrapper.vm as any).isOpen).toBe(true)
			expect(document.body.querySelector('.frag-dropdown-body')).not.toBeNull()

			// Clicking genuinely outside closes the dropdown
			const outsideBtn = wrapper.find('.outside-btn').element as HTMLElement
			outsideBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
			await nextTick()
			expect((wrapper.vm as any).isOpen).toBe(false)
		})

		it('falls back to body when custom KModal omits .modal-portal, and targets modalId when present without .modal-portal class', async () => {
			// Case 1: Custom KModal omits portal host entirely -> fallback to body
			vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
				katluxToolkit: { activePreset: 'modal-no-portal' }
			} as any)

			const ModalWithoutPortal = defineComponent({
				name: 'ModalWithoutPortal',
				props: ['modalId', 'opened', 'closeOnOutsideClick', 'closeModal'],
				template: `
					<section v-if="opened" class="custom-modal-shell">
						<slot name="content" />
					</section>
				`
			})

			registerPresetComponents('modal-no-portal', {
				'./components/KModal/KModal.vue': ModalWithoutPortal
			})

			const HostNoPortal = defineComponent({
				components: { KModal, KDropdown },
				setup() {
					const modalOpen = ref(true)
					const ddOpen = ref(true)
					return { modalOpen, ddOpen }
				},
				template: `
					<KModal v-model="modalOpen">
						<template #content>
							<KDropdown v-model:isOpen="ddOpen">
								<div class="dd-no-portal-content">Rendered in body fallback</div>
							</KDropdown>
						</template>
					</KModal>
				`
			})

			const wrapper1 = trackMount(mount(HostNoPortal, {
				attachTo: document.body,
				global: { directives: { 'click-outside': clickOutside } }
			}))

			await nextTick()
			await nextTick()
			await nextTick()

			expect(document.body.querySelector('.dd-no-portal-content')).not.toBeNull()
			wrapper1.unmount()

			// Case 2: Custom KModal provides <aside :id="modalId"> without default .modal-portal class
			clearPresetComponentCache()
			vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
				katluxToolkit: { activePreset: 'modal-custom-portal' }
			} as any)

			const ModalCustomPortal = defineComponent({
				name: 'ModalCustomPortal',
				props: ['modalId', 'opened', 'closeOnOutsideClick', 'closeModal'],
				template: `
					<section v-if="opened" class="custom-modal-shell">
						<aside class="custom-portal-host" :id="modalId"></aside>
						<slot name="content" />
					</section>
				`
			})

			registerPresetComponents('modal-custom-portal', {
				'./components/KModal/KModal.vue': ModalCustomPortal
			})

			const HostCustomPortal = defineComponent({
				components: { KModal, KDropdown },
				setup() {
					const modalOpen = ref(true)
					const ddOpen = ref(true)
					return { modalOpen, ddOpen }
				},
				template: `
					<KModal v-model="modalOpen">
						<template #content>
							<KDropdown v-model:isOpen="ddOpen">
								<div class="dd-custom-portal-content">Inside custom portal</div>
							</KDropdown>
						</template>
					</KModal>
				`
			})

			const wrapper2 = trackMount(mount(HostCustomPortal, {
				attachTo: document.body,
				global: { directives: { 'click-outside': clickOutside } }
			}))

			await nextTick()
			await nextTick()
			await nextTick()

			const customPortalHost = wrapper2.find('.custom-portal-host').element
			expect(customPortalHost.querySelector('.dd-custom-portal-content')).not.toBeNull()
		})
	})

	describe('KContextMenu custom preset & Vue component target resilience', () => {
		it('works with a custom KContextMenu preset using onContextMenu prop without registerSourceRef', async () => {
			vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
				katluxToolkit: { activePreset: 'custom-ctx' }
			} as any)

			const CustomContextMenu = defineComponent({
				name: 'CustomContextMenu',
				props: ['open', 'menuRect', 'clickoutside', 'closeMenu', 'onContextMenu', 'teleportTarget', 'isInModal'],
				template: `
					<article class="custom-ctx-zone" @contextmenu="onContextMenu">
						Right Click Zone
						<Teleport v-if="open && teleportTarget" :to="teleportTarget">
							<menu v-click-outside="clickoutside" class="custom-ctx-popup">
								<slot :close="closeMenu" />
							</menu>
						</Teleport>
					</article>
				`
			})

			registerPresetComponents('custom-ctx', {
				'./components/KContextMenu/KContextMenu.vue': CustomContextMenu
			})

			const Host = defineComponent({
				components: { KContextMenu },
				setup() {
					const isOpen = ref(false)
					return { isOpen }
				},
				template: `
					<KContextMenu v-model:isOpen="isOpen">
						<template #default="{ close }">
							<button class="custom-ctx-action" @click="close()">Run</button>
						</template>
					</KContextMenu>
				`
			})

			const wrapper = trackMount(mount(Host, {
				attachTo: document.body,
				global: { directives: { 'click-outside': clickOutside } }
			}))

			await wrapper.find('.custom-ctx-zone').trigger('contextmenu', { clientX: 40, clientY: 50 })
			await nextTick()
			await nextTick()

			expect((wrapper.vm as any).isOpen).toBe(true)
			const actionBtn = document.body.querySelector('.custom-ctx-action') as HTMLButtonElement | null
			expect(actionBtn).not.toBeNull()

			actionBtn!.click()
			await nextTick()
			expect((wrapper.vm as any).isOpen).toBe(false)
		})

		it('accepts a ComponentPublicInstance (including fragment) as KContextMenu target prop', async () => {
			const FragmentTrigger = defineComponent({
				name: 'FragmentTrigger',
				template: `
					<div class="ctx-frag-target">Target Root</div>
					<span class="ctx-frag-extra">Extra</span>
				`
			})

			const Host = defineComponent({
				components: { FragmentTrigger, KContextMenu },
				setup() {
					const targetRef = ref<any>(null)
					const isOpen = ref(false)
					return { targetRef, isOpen }
				},
				template: `
					<div>
						<FragmentTrigger ref="targetRef" />
						<KContextMenu :target="targetRef" v-model:isOpen="isOpen">
							<button class="ctx-item">Action</button>
						</KContextMenu>
					</div>
				`
			})

			const wrapper = trackMount(mount(Host, {
				attachTo: document.body,
				global: { directives: { 'click-outside': clickOutside } }
			}))

			await nextTick()
			await nextTick()

			await wrapper.find('.ctx-frag-target').trigger('contextmenu', { clientX: 25, clientY: 35 })
			await nextTick()
			await nextTick()

			expect((wrapper.vm as any).isOpen).toBe(true)
			expect(document.body.querySelector('.ctx-item')).not.toBeNull()
		})
	})

	describe('KTooltip custom preset resilience', () => {
		it('positions and toggles when custom KTooltip preset omits registerWrapperRef', async () => {
			allowExpectedWarnings()
			vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
				katluxToolkit: { activePreset: 'custom-tip' }
			} as any)

			const MinimalTooltip = defineComponent({
				name: 'MinimalTooltip',
				props: ['visible', 'tooltipStyle', 'showTooltip', 'hideTooltip', 'text', 'position', 'disabled'],
				template: `
					<span class="custom-tip-trigger" @mouseenter="showTooltip($event)" @mouseleave="hideTooltip">
						<slot />
					</span>
					<Teleport v-if="visible" to="body">
						<aside class="custom-tip-popover" :style="tooltipStyle">{{ text }}</aside>
					</Teleport>
				`
			})

			registerPresetComponents('custom-tip', {
				'./components/KTooltip/KTooltip.vue': MinimalTooltip
			})

			const wrapper = trackMount(mount(KTooltip, {
				props: { text: 'Custom Tip Text', position: 'bottom' },
				slots: { default: '<em>Hover me</em>' },
				attachTo: document.body
			}))

			const trigger = wrapper.find('.custom-tip-trigger')
			vi.spyOn(trigger.element, 'getBoundingClientRect').mockReturnValue({
				top: 10, left: 20, right: 100, bottom: 40, width: 80, height: 30, x: 20, y: 10, toJSON: () => ({})
			})

			await trigger.trigger('mouseenter')
			await nextTick()

			const popover = document.body.querySelector('.custom-tip-popover') as HTMLElement | null
			expect(popover).not.toBeNull()
			expect(popover?.textContent).toContain('Custom Tip Text')
			expect(popover?.style.top).toBe('40px')
			expect(popover?.style.left).toBe('60px')

			await trigger.trigger('mouseleave')
			await nextTick()
			expect(document.body.querySelector('.custom-tip-popover')).toBeNull()
		})
	})

	describe('KCalendarMonth custom nested table preset navigation', () => {
		it('navigates days via arrow keys even when each day is wrapped in <td> cells', async () => {
			vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
				katluxToolkit: { activePreset: 'table-cal' }
			} as any)

			const TableCalendarMonth = defineComponent({
				name: 'TableCalendarMonth',
				props: ['year', 'month', 'weekdays', 'calendarDays', 'focusedDay', 'focusRequestId', 'onDayKeyDown', 'selectDay'],
				setup() {
					const dayRefs = new Map<number, { focus?: () => void }>()
					const setDayRef = (day: number | string, el: any) => {
						if (typeof day !== 'number') return
						if (el && typeof el.focus === 'function') dayRefs.set(day, el)
						else dayRefs.delete(day)
					}
					return { dayRefs, setDayRef }
				},
				watch: {
					focusRequestId(reqId: number, prevReqId: number) {
						if (reqId && reqId !== prevReqId && typeof this.focusedDay === 'number') {
							this.dayRefs.get(this.focusedDay)?.focus?.()
						}
					}
				},
				template: `
					<table class="custom-cal-table">
						<tbody>
							<tr>
								<td v-for="(day, idx) in calendarDays" :key="idx" class="custom-day-cell">
									<button
										v-if="day"
										type="button"
										:ref="(el) => setDayRef(day, el)"
										:data-custom-day="day"
										@keydown="onDayKeyDown && onDayKeyDown($event, day)"
										@click="selectDay(day)"
									>{{ day }}</button>
								</td>
							</tr>
						</tbody>
					</table>
				`
			})

			registerPresetComponents('table-cal', {
				'./components/KCalendarMonth/KCalendarMonth.vue': TableCalendarMonth
			})

			const wrapper = trackMount(mount(KCalendarMonth, {
				props: { year: 2026, month: 6 },
				attachTo: document.body
			}))

			const day10 = wrapper.find('[data-custom-day="10"]')
			const day11 = wrapper.find('[data-custom-day="11"]')
			const day17 = wrapper.find('[data-custom-day="17"]')

			;(day10.element as HTMLElement).focus()
			expect(document.activeElement).toBe(day10.element)

			await day10.trigger('keydown', { key: 'ArrowRight' })
			expect(document.activeElement).toBe(day11.element)

			await day11.trigger('keydown', { key: 'ArrowLeft' })
			expect(document.activeElement).toBe(day10.element)

			await day10.trigger('keydown', { key: 'ArrowDown' })
			expect(document.activeElement).toBe(day17.element)
		})
	})

	describe('KGantt timeline panning with custom KDatatable omitting data-field', () => {
		it('still initiates timeline pan via [data-gantt-timeline] when custom KDatatable omits data-field', async () => {
			vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
				katluxToolkit: { activePreset: 'alt-dt' }
			} as any)

			const CustomDatatable = defineComponent({
				name: 'CustomDatatable',
				props: ['dataProvider', 'visibleFields', 'cellSlots', 'headerSlots'],
				setup(props) {
					const rows = ref((props.dataProvider as any)?.pageData?.value || (props.dataProvider as any)?.pageData || [])
					return { rows }
				},
				template: `
					<div class="alt-dt">
						<div v-for="(row, rIdx) in rows" :key="rIdx" class="alt-dt-row">
							<div v-for="field in visibleFields" :key="field" class="alt-dt-cell">
								<component
									v-if="cellSlots && cellSlots['cell-' + field]"
									:is="cellSlots['cell-' + field]"
									:row="row"
									:field="field"
									:value="row[field]"
								/>
							</div>
						</div>
					</div>
				`
			})

			registerPresetComponents('alt-dt', {
				'./components/KDatatable/KDatatable.vue': CustomDatatable
			})

			const dp = new CTreeClientDataProvider({ idKey: 'id', parentKey: 'parentId' })
			dp.setData([
				{
					id: 1,
					resource: 'Team A',
					tasks: [{ id: 't1', title: 'Task', startDate: '2026-03-01', endDate: '2026-03-05' }]
				}
			])

			const wrapper = trackMount(mount(KGantt, {
				props: {
					dataProvider: dp,
					columns: [{ field: 'resource', header: 'Resource' }],
					startDate: '2026-03-01',
					endDate: '2026-03-31',
					mode: 'date'
				},
				global: {
					components: { KTreeView, KDatatable },
					stubs: {
						KButton: { template: '<button><slot /></button>' },
						KIcon: { template: '<i />' }
					}
				},
				attachTo: document.body
			}))

			await nextTick()
			const cell = wrapper.find('.gantt-cell')
			expect(cell.exists()).toBe(true)

			await cell.trigger('mousedown', { button: 0, clientX: 200, clientY: 20 })
			window.dispatchEvent(new MouseEvent('mousemove', { clientX: 150, clientY: 20 }))
			window.dispatchEvent(new MouseEvent('mouseup', { clientX: 150, clientY: 20 }))

			expect(wrapper.emitted('update:startingPoint')).toBeDefined()
			expect(wrapper.emitted('update:endingPoint')).toBeDefined()
		})
	})
})
