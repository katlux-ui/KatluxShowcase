import { ref, computed, type PropType } from 'vue'

export interface KMultiTabsTab {
  id: string
  title: string
  slotName?: string
  component?: any
  props?: Record<string, any>
  content?: string
  isOpen?: boolean
}

export interface KMultiTabsGroup {
  id: string
  tabs: KMultiTabsTab[]
}

// Backward-compatible type aliases
export type MultiTabsTab = KMultiTabsTab
export type MultiTabsGroup = KMultiTabsGroup

export const KMultiTabsDefaultProps = {
  modelValue: {
    type: Array as PropType<KMultiTabsGroup[]>,
    default: undefined
  }
}

export const MultiTabsDefaultProps = KMultiTabsDefaultProps

export function useKMultiTabsLogic(props: any, emit: any) {
  const internalGroups = ref<KMultiTabsGroup[]>([{ id: 'default', tabs: [] }])

  const groups = computed<KMultiTabsGroup[]>({
    get: () => props.modelValue || internalGroups.value,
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
