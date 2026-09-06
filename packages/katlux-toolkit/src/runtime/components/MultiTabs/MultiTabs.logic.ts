import { ref, computed, type PropType } from 'vue'

export interface MultiTabsTab {
  id: string
  title: string
  slotName?: string
  component?: any
  props?: Record<string, any>
  isOpen?: boolean
}

export interface MultiTabsGroup {
  id: string
  tabs: MultiTabsTab[]
}

export const MultiTabsDefaultProps = {
  modelValue: {
    type: Array as PropType<MultiTabsGroup[]>,
    default: undefined
  }
}

export function useMultiTabsLogic(props: any, emit: any) {
  const internalGroups = ref<MultiTabsGroup[]>([{ id: 'default', tabs: [] }])

  const groups = computed<MultiTabsGroup[]>({
    get: () => props.modelValue || internalGroups.value,
    set: (val: MultiTabsGroup[]) => {
      emit('update:modelValue', val)
      if (props.modelValue === undefined) {
        internalGroups.value = val
      }
    }
  })

  const addTab = (tab: MultiTabsTab, groupId?: string) => {
    const targetGroupId = groupId || groups.value[0]?.id

    const newGroups = groups.value.map(group => {
      if (group.id !== targetGroupId) return group

      const existingTabIndex = group.tabs.findIndex(t => t.id === tab.id)
      let newTabs: MultiTabsTab[]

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

  const splitScreen = (initialTab?: MultiTabsTab) => {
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
