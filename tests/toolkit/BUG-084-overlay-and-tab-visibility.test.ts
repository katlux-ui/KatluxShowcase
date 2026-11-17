import { describe, it, expect, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, ref, nextTick } from 'vue'
import KCombobox from '../../packages/katlux-toolkit/src/runtime/components/KCombobox/KCombobox.global.vue'
import KContextMenu from '../../packages/katlux-toolkit/src/runtime/components/KContextMenu/KContextMenu.global.vue'
import KDropdown from '../../packages/katlux-toolkit/src/runtime/components/KDropdown/KDropdown.global.vue'
import KTabs from '../../packages/katlux-toolkit/src/runtime/components/KTabs/KTabs.global.vue'
import KTabItem from '../../packages/katlux-toolkit/src/runtime/components/KTabs/KTabItem.global.vue'
import KMultiTabs from '../../packages/katlux-toolkit/src/runtime/components/KMultiTabs/KMultiTabs.global.vue'
import ShowcaseViewer from '../../apps/showcase/components/ShowcaseViewer.vue'
import { clickOutside } from '../../packages/katlux-toolkit/src/runtime/directives/clickOutside'
import { useKDropdownLogic } from '../../packages/katlux-toolkit/src/runtime/components/KDropdown/KDropdown.logic'
import { useKContextMenuLogic } from '../../packages/katlux-toolkit/src/runtime/components/KContextMenu/KContextMenu.logic'
import { CFlatClientDataProvider } from '@katlux/providers'

function createComboboxProvider(data: any[]) {
  const dp = new CFlatClientDataProvider()
  dp.setData(data)
  return dp
}

const mountedWrappers: VueWrapper<any>[] = []

function trackMount<T>(wrapper: VueWrapper<T>): VueWrapper<T> {
  mountedWrappers.push(wrapper)
  return wrapper
}

afterEach(() => {
  while (mountedWrappers.length > 0) {
    mountedWrappers.pop()?.unmount()
  }
  document.body.innerHTML = ''
})

describe('BUG-084: Overlay dismissal, focus safety, and single-active tab visibility', () => {
  describe('KCombobox dropdown dismissal & focus restoration', () => {
    const sampleOptions = [
      { label: 'Apple', value: 'apple' },
      { label: 'Banana', value: 'banana' },
      { label: 'Cherry', value: 'cherry' },
    ]

    it('closes and unmounts dropdown immediately when selecting an option with closeOnSelect: true', async () => {
      const Host = defineComponent({
        components: { KCombobox },
        setup() {
          const selected = ref<string | null>(null)
          const dataProvider = createComboboxProvider(sampleOptions)
          return { selected, dataProvider }
        },
        template: `
          <div>
            <KCombobox
              v-model="selected"
              :dataProvider="dataProvider"
              labelField="label"
              valueField="value"
              :closeOnSelect="true"
              :virtualScroll="false"
            />
          </div>
        `,
      })

      const wrapper = trackMount(mount(Host, {
        attachTo: document.body,
        global: {
          directives: { 'click-outside': clickOutside },
        },
      }))

      const trigger = wrapper.find('[role="combobox"]')
      await trigger.trigger('click')
      await nextTick()
      await nextTick()

      const optionsDropdown = document.body.querySelector('.KCombobox__options')
      expect(optionsDropdown).not.toBeNull()

      const optionEl = Array.from(document.body.querySelectorAll('[role="option"]'))
        .find((el) => el.textContent?.includes('Banana')) as HTMLElement | undefined
      expect(optionEl).toBeDefined()

      optionEl!.click()
      await nextTick()
      await nextTick()

      expect((wrapper.vm as any).selected).toBe('banana')
      expect(document.body.querySelector('.KCombobox__options')).toBeNull()
      expect(document.activeElement).toBe(trigger.element)
    })

    it('keeps dropdown open when selecting an option with closeOnSelect: false (negative pair)', async () => {
      const Host = defineComponent({
        components: { KCombobox },
        setup() {
          const selected = ref<string[]>([])
          const dataProvider = createComboboxProvider(sampleOptions)
          return { selected, dataProvider }
        },
        template: `
          <div>
            <KCombobox
              v-model="selected"
              :dataProvider="dataProvider"
              labelField="label"
              valueField="value"
              :multiSelect="true"
              :closeOnSelect="false"
              :virtualScroll="false"
            />
          </div>
        `,
      })

      const wrapper = trackMount(mount(Host, {
        attachTo: document.body,
        global: {
          directives: { 'click-outside': clickOutside },
        },
      }))

      await wrapper.find('[role="combobox"]').trigger('click')
      await nextTick()
      await nextTick()

      const optionEl = Array.from(document.body.querySelectorAll('[role="option"]'))
        .find((el) => el.textContent?.includes('Apple')) as HTMLElement | undefined
      expect(optionEl).toBeDefined()

      optionEl!.click()
      await nextTick()
      await nextTick()

      expect((wrapper.vm as any).selected).toEqual(['apple'])
      expect(document.body.querySelector('.KCombobox__options')).not.toBeNull()
    })

    it('closes on outside click without stealing focus from an external input, and stays open on inside click', async () => {
      const Host = defineComponent({
        components: { KCombobox },
        setup() {
          const selected = ref<string | null>(null)
          const dataProvider = createComboboxProvider(sampleOptions)
          return { selected, dataProvider }
        },
        template: `
          <div>
            <input id="external-input" type="text" />
            <KCombobox
              v-model="selected"
              :dataProvider="dataProvider"
              labelField="label"
              valueField="value"
              :searchbox="true"
              :virtualScroll="false"
            />
          </div>
        `,
      })

      const wrapper = trackMount(mount(Host, {
        attachTo: document.body,
        global: {
          directives: { 'click-outside': clickOutside },
        },
      }))

      const trigger = wrapper.find('[role="combobox"]')
      await trigger.trigger('click')
      await nextTick()
      await nextTick()

      const searchInput = document.body.querySelector('.KCombobox__options-content input') as HTMLElement | null
      expect(searchInput).not.toBeNull()

      // Inside click keeps dropdown mounted
      searchInput!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await nextTick()
      expect(document.body.querySelector('.KCombobox__options')).not.toBeNull()

      // Outside click on external input closes dropdown AND preserves external focus
      const externalInput = document.getElementById('external-input') as HTMLInputElement
      externalInput.focus()
      externalInput.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await nextTick()
      await nextTick()

      expect(document.body.querySelector('.KCombobox__options')).toBeNull()
      expect(document.activeElement).toBe(externalInput)
    })

    it('cancels queued nextTick open when KDropdown isOpen rapidly flips true -> false', async () => {
      const isOpen = ref(false)
      const emit = () => {}
      const { open } = useKDropdownLogic(
        {
          get isOpen() {
            return isOpen.value
          },
          direction: 'bottom',
          align: 'left',
        } as any,
        emit
      )

      isOpen.value = true
      await nextTick() // triggers watch callback (which schedules open.value = true on nextTick)
      isOpen.value = false
      await nextTick()
      await nextTick()

      expect(open.value).toBe(false)
    })
  })

  describe('KContextMenu action dismissal, propagation safety, and focus restoration', () => {
    it('closes menu immediately when clicking a menu item without manual close() or with @click.stop, and restores focus', async () => {
      let normalActionCount = 0
      let stopActionCount = 0

      const Host = defineComponent({
        components: { KContextMenu },
        setup() {
          const isOpen = ref(false)
          const onNormal = () => { normalActionCount += 1 }
          const onStop = () => { stopActionCount += 1 }
          return { isOpen, onNormal, onStop }
        },
        template: `
          <div>
            <button id="ctx-trigger">Trigger</button>
            <KContextMenu target="#ctx-trigger" v-model:isOpen="isOpen">
              <div class="menu-items">
                <button class="item-no-close" @click="onNormal">Execute Only</button>
                <a class="menu-link item-stop" href="#act" @click.prevent.stop="onStop">Stop Prop Action</a>
              </div>
            </KContextMenu>
          </div>
        `,
      })

      const wrapper = trackMount(mount(Host, {
        attachTo: document.body,
        global: {
          directives: { 'click-outside': clickOutside },
        },
      }))
      await nextTick()

      const triggerBtn = document.getElementById('ctx-trigger') as HTMLButtonElement
      triggerBtn.focus()
      triggerBtn.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 50 }))
      await nextTick()
      await nextTick()

      const itemNoClose = document.body.querySelector('.KContextMenu .item-no-close') as HTMLButtonElement | null
      expect(itemNoClose).not.toBeNull()

      itemNoClose!.click()
      await nextTick()
      await nextTick()

      expect(normalActionCount).toBe(1)
      expect((wrapper.vm as any).isOpen).toBe(false)
      expect(document.body.querySelector('.KContextMenu')).toBeNull()
      expect(document.activeElement).toBe(triggerBtn)

      // Reopen and verify @click.stop item also executes action AND closes menu
      triggerBtn.focus()
      triggerBtn.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 60 }))
      await nextTick()
      await nextTick()

      const itemStop = document.body.querySelector('.KContextMenu .item-stop') as HTMLElement | null
      expect(itemStop).not.toBeNull()

      itemStop!.click()
      await nextTick()
      await nextTick()

      expect(stopActionCount).toBe(1)
      expect((wrapper.vm as any).isOpen).toBe(false)
      expect(document.body.querySelector('.KContextMenu')).toBeNull()
      expect(document.activeElement).toBe(triggerBtn)
    })

    it('keeps menu open on disabled item click and closes on outside contextmenu without stealing external focus (negative/paired)', async () => {
      let disabledClicks = 0

      const Host = defineComponent({
        components: { KContextMenu },
        setup() {
          const isOpen = ref(false)
          const onDisabled = () => { disabledClicks += 1 }
          return { isOpen, onDisabled }
        },
        template: `
          <div>
            <button id="ctx-trigger-2">Trigger 2</button>
            <input id="outside-ctx-input" type="text" />
            <KContextMenu target="#ctx-trigger-2" v-model:isOpen="isOpen">
              <div class="menu-items">
                <button class="item-disabled" disabled @click="onDisabled">Disabled</button>
                <a class="menu-link disabled" aria-disabled="true" @click.prevent>Aria Disabled</a>
              </div>
            </KContextMenu>
          </div>
        `,
      })

      const wrapper = trackMount(mount(Host, {
        attachTo: document.body,
        global: {
          directives: { 'click-outside': clickOutside },
        },
      }))
      await nextTick()

      const triggerBtn = document.getElementById('ctx-trigger-2') as HTMLButtonElement
      triggerBtn.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }))
      await nextTick()
      await nextTick()

      const disabledBtn = document.body.querySelector('.KContextMenu .item-disabled') as HTMLButtonElement
      const disabledLink = document.body.querySelector('.KContextMenu a.menu-link.disabled') as HTMLElement
      expect(disabledBtn).not.toBeNull()
      expect(disabledLink).not.toBeNull()

      disabledBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      disabledLink.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await nextTick()

      expect(disabledClicks).toBe(0)
      expect((wrapper.vm as any).isOpen).toBe(true)
      expect(document.body.querySelector('.KContextMenu')).not.toBeNull()

      // Right-clicking outside closes the menu without stealing focus from an external input
      const outsideInput = document.getElementById('outside-ctx-input') as HTMLInputElement
      outsideInput.focus()
      outsideInput.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
      await nextTick()
      await nextTick()

      expect((wrapper.vm as any).isOpen).toBe(false)
      expect(document.body.querySelector('.KContextMenu')).toBeNull()
      expect(document.activeElement).toBe(outsideInput)
    })

    it('cancels queued nextTick open when KContextMenu isOpen rapidly flips true -> false', async () => {
      const isOpen = ref(false)
      const emit = () => {}
      const { open } = useKContextMenuLogic(
        {
          get isOpen() {
            return isOpen.value
          },
        } as any,
        emit
      )

      isOpen.value = true
      await nextTick()
      isOpen.value = false
      await nextTick()
      await nextTick()

      expect(open.value).toBe(false)
    })
  })

  describe('KTabs, KTabItem, ShowcaseViewer, and KMultiTabs single-active panel visibility', () => {
    it('enforces single active .KTab-item panel even if multiple KTabItems declare isOpen and during tab switches', async () => {
      const Host = defineComponent({
        components: { KTabs, KTabItem },
        template: `
          <KTabs>
            <KTabItem title="Tab 1" :isOpen="true"><div class="panel-1">Content 1</div></KTabItem>
            <KTabItem title="Tab 2" :isOpen="true"><div class="panel-2">Content 2</div></KTabItem>
            <KTabItem title="Tab 3"><div class="panel-3">Content 3</div></KTabItem>
          </KTabs>
        `,
      })

      const wrapper = trackMount(mount(Host, { attachTo: document.body }))
      await nextTick()

      const panels = wrapper.findAll('.KTab-item')
      expect(panels).toHaveLength(3)

      const countVisible = () =>
        panels.filter((p) => (p.element as HTMLElement).style.display !== 'none').length

      // Only one panel is visible initially (never stacked)
      expect(countVisible()).toBe(1)

      const tabButtons = wrapper.findAll('.k-tab-btn')
      expect(tabButtons).toHaveLength(3)

      await tabButtons[2].trigger('click')
      await nextTick()

      expect(countVisible()).toBe(1)
      expect((panels[0].element as HTMLElement).style.display).toBe('none')
      expect(panels[0].attributes('aria-hidden')).toBe('true')
      expect((panels[1].element as HTMLElement).style.display).toBe('none')
      expect(panels[1].attributes('aria-hidden')).toBe('true')
      expect((panels[2].element as HTMLElement).style.display).not.toBe('none')
      expect(panels[2].attributes('aria-hidden')).toBe('false')
    })

    it('hides inactive tab panel in ShowcaseViewer when toggling between Showcase and Code Usage', async () => {
      const Host = defineComponent({
        components: { ShowcaseViewer },
        template: `
          <ShowcaseViewer title="Demo">
            <template #showcase><div class="demo-preview">Preview Body</div></template>
            <template #code><pre class="demo-code">Code Body</pre></template>
          </ShowcaseViewer>
        `,
      })

      const wrapper = trackMount(mount(Host, {
        attachTo: document.body,
        global: {
          components: { KTabs },
        },
      }))
      await nextTick()

      const panels = wrapper.findAll('.KTab-item')
      expect(panels).toHaveLength(2)
      expect((panels[0].element as HTMLElement).style.display).not.toBe('none')
      expect((panels[1].element as HTMLElement).style.display).toBe('none')
      expect(panels[1].attributes('aria-hidden')).toBe('true')

      const tabButtons = wrapper.findAll('.k-tab-btn')
      await tabButtons[1].trigger('click')
      await nextTick()

      expect((panels[0].element as HTMLElement).style.display).toBe('none')
      expect(panels[0].attributes('aria-hidden')).toBe('true')
      expect((panels[1].element as HTMLElement).style.display).not.toBe('none')
      expect(panels[1].attributes('aria-hidden')).toBe('false')
    })

    it('keeps only the active tab panel visible inside each KMultiTabs group', async () => {
      const groups = ref([
        {
          id: 'main',
          tabs: [
            { id: 't1', title: 'First', content: 'First body', isOpen: true },
            { id: 't2', title: 'Second', content: 'Second body', isOpen: true },
          ],
        },
      ])

      const wrapper = trackMount(mount(KMultiTabs, {
        props: { groups: groups.value },
        attachTo: document.body,
        global: {
          components: { KTabs },
        },
      }))
      await nextTick()

      const panels = wrapper.findAll('.KTab-item')
      expect(panels).toHaveLength(2)
      const visibleCount = panels.filter((p) => (p.element as HTMLElement).style.display !== 'none').length
      expect(visibleCount).toBe(1)
    })
  })
})
