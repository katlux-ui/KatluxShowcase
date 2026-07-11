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

  const groups = computed({
    get: () => props.modelValue || internalGroups.value,
    set: (val) => {
      emit('update:modelValue', val)
      if (props.modelValue === undefined) {
        internalGroups.value = val
      }
    }
  })

  const addTab = (tab: MultiTabsTab, groupId?: string) => {
    const gs = [...groups.value]
    const targetGroupId = groupId || gs[0]?.id
    const group = gs.find(g => g.id === targetGroupId)
    
    if (group) {
      group.tabs.forEach(t => t.isOpen = false)
      
      const existingTabIndex = group.tabs.findIndex(t => t.id === tab.id)
      if (existingTabIndex >= 0) {
        group.tabs[existingTabIndex].isOpen = true
      } else {
        group.tabs.push({ ...tab, isOpen: true })
      }
      
      groups.value = gs
    }
  }

  const splitScreen = (initialTab?: MultiTabsTab) => {
    const gs = [...groups.value]
    const newId = `group-${Date.now()}`
    const tabs = initialTab ? [{ ...initialTab, isOpen: true }] : []
    gs.push({ id: newId, tabs })
    groups.value = gs
    return newId
  }

  const closeSplit = (groupId: string) => {
    const gs = groups.value.filter(g => g.id !== groupId)
    groups.value = gs.length > 0 ? gs : [{ id: 'default', tabs: [] }]
  }

  return {
    groups,
    addTab,
    splitScreen,
    closeSplit
  }
}
