import { ref, computed, type PropType } from 'vue'
import type { KMultiTabsTab, KMultiTabsGroup, KMultiTabsProps, KMultiTabsEmits } from '@katlux/toolkit/types'

export type { KMultiTabsTab, KMultiTabsGroup, KMultiTabsProps, KMultiTabsEmits, MultiTabsTab, MultiTabsGroup } from '@katlux/toolkit/types'

export const KMultiTabsDefaultProps = {
  modelValue: {
    type: Array as PropType<KMultiTabsGroup[]>,
    default: undefined
  }
}

export const MultiTabsDefaultProps = KMultiTabsDefaultProps

export function useKMultiTabsLogic(props: KMultiTabsProps, emit: KMultiTabsEmits) {
  const internalGroups = ref<KMultiTabsGroup[]>([{ id: 'default', tabs: [] }])

  const groups = computed<KMultiTabsGroup[]>({
    get: () => (props.modelValue || internalGroups.value) as KMultiTabsGroup[],
    set: (val: KMultiTabsGroup[]) => {
      emit('update:modelValue', val)
      if (props.modelValue === undefined) {
        internalGroups.value = val
      }
    }
  })

  const addTab = (tab: KMultiTabsTab, groupId?: string) => {
    const targetGroupId = groupId || groups.value[0]?.id

    const newGroups = groups.value.map(group => {
      if (group.id !== targetGroupId) return group

      const existingTabIndex = group.tabs.findIndex(t => t.id === tab.id)
      let newTabs: KMultiTabsTab[]

      if (existingTabIndex >= 0) {
        newTabs = group.tabs.map((t, idx) => ({
          ...t,
          isOpen: idx === existingTabIndex
        }))
      } else {
        newTabs = [
          ...group.tabs.map(t => ({ ...t, isOpen: false })),
          { ...tab, isOpen: true }
        ]
      }

      return {
        ...group,
        tabs: newTabs
      }
    })

    groups.value = newGroups
  }

  const splitScreen = (initialTab?: KMultiTabsTab) => {
    const newId = `group-${Date.now()}`
    const tabs = initialTab ? [{ ...initialTab, isOpen: true }] : []
    const newGroups = [
      ...groups.value.map(g => ({ ...g, tabs: [...g.tabs] })),
      { id: newId, tabs }
    ]
    groups.value = newGroups
    return newId
  }

  const closeSplit = (groupId: string) => {
    const filtered = groups.value
      .filter(g => g.id !== groupId)
      .map(g => ({ ...g, tabs: [...g.tabs] }))
    groups.value = filtered.length > 0 ? filtered : [{ id: 'default', tabs: [] }]
  }

  return {
    groups,
    addTab,
    splitScreen,
    closeSplit
  }
}

export const useMultiTabsLogic = useKMultiTabsLogic
