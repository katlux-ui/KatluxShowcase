<template lang="pug">
KGrid.k-multi-tabs(direction="row" align="stretch" flexChild :noGap="true")
  template(v-for="(group, groupIndex) in groups" :key="group.id || groupIndex")
    .k-multi-tabs-pane(:class="{ 'has-divider': groupIndex > 0 }")
      KTabs.k-multi-tabs-tabs(v-if="group.tabs && group.tabs.length > 0")
        KTabItem(v-for="tab in group.tabs" :key="tab.id" :title="tab.title" :isOpen="tab.isOpen")
          .k-multi-tabs-tab-content
            slot(:name="tab.slotName || tab.id" :tab="tab")
              component(v-if="tab.component" :is="tab.component" v-bind="tab.props")
              .default-tab-content(v-else)
                h3.default-tab-title {{ tab.title }}
                p.default-tab-desc {{ tab.content || t('Content for') + ' ' + tab.title }}
      .k-multi-tabs-empty(v-else)
        slot(name="empty" :group="group")
          span {{ t('No tabs open') }}
</template>

<script lang="ts" setup>
import type { KMultiTabsGroup, KMultiTabsTab } from '#toolkit/components/KMultiTabs/KMultiTabs.logic'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

defineProps<{
  groups: KMultiTabsGroup[]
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

.k-multi-tabs-pane {
  flex: 1 1 0%;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;

  &.has-divider {
    border-left: 1px solid var(--border-color-light, #e2e8f0);
  }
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
  height: 100%;

  :deep(.KTab) {
    height: 100%;
    display: flex;
    flex-direction: column;
    max-width: 100%;
  }

  :deep(.KPanel) {
    height: 100%;
    border: none;
    border-radius: 0;
    box-shadow: none;
    background: transparent;
    display: flex;
    flex-direction: column;
  }

  :deep(.KPanel--header) {
    background: var(--bg-surface-secondary, var(--panel-header-bg-default, #f8fafc));
    border-bottom: 1px solid var(--border-color-light, #e2e8f0);
    padding: 0.35rem 0.5rem;
  }

  :deep(.KPanel--content) {
    flex: 1 1 auto;
    overflow: auto;
    padding: 0;
  }
}

.k-multi-tabs-tab-content {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: auto;
  padding: 1.25rem;
  box-sizing: border-box;

  > * {
    flex: 1 1 auto;
    height: 100%;
  }
}

.default-tab-content {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;

  .default-tab-title {
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--font-color-primary, #0f172a);
    margin: 0;
  }

  .default-tab-desc {
    color: var(--font-color-secondary, #64748b);
    font-size: 0.95rem;
    margin: 0;
  }
}
</style>
