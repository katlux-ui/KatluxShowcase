<template lang="pug">
KGrid.k-multi-tabs(direction="row" align="stretch" flexChild)
  template(v-for="(group, groupIndex) in groups" :key="group.id || groupIndex")
      KTabs.k-multi-tabs-tabs(v-if="group.tabs && group.tabs.length > 0")
        KTabItem(v-for="tab in group.tabs" :key="tab.id" :title="tab.title" :isOpen="tab.isOpen")
          .k-multi-tabs-tab-content
            slot(:name="tab.slotName || tab.id" :tab="tab")
              component(v-if="tab.component" :is="tab.component" v-bind="tab.props")
      .k-multi-tabs-empty(v-else)
        slot(name="empty" :group="group")
          span {{ t('No tabs open') }}
</template>

<script lang="ts" setup>
import type { KMultiTabsTab } from '#toolkit/components/KMultiTabs/KMultiTabs.logic'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const props = defineProps<{
  groups: any[]
  addTab: (tab: KMultiTabsTab, groupId?: string) => void
  splitScreen: (initialTab?: KMultiTabsTab) => string
  closeSplit: (groupId: string) => void
}>()

const { t } = useKatluxI18n()
</script>

<style lang="scss" scoped>
.k-multi-tabs {
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.k-multi-tabs-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  flex: 1 1 0%;
  min-width: 0;
}
.k-multi-tabs-tabs {
  box-sizing: border-box;

  flex: 1 1 0%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  > * {
    height: 100%;
    min-width: 0;
  }
}
.k-multi-tabs-tab-content {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: auto;

  > * {
    flex: 1 1 auto;
    height: 100%;
  }
}
</style>
