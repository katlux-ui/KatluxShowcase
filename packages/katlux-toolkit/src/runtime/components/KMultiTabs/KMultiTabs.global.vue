<script lang="ts" setup>
import { useKMultiTabsLogic, KMultiTabsDefaultProps, type KMultiTabsEmits } from './KMultiTabs.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KMultiTabsDefault from '../../presets/default/components/KMultiTabs/KMultiTabs.vue'

const props = defineProps(KMultiTabsDefaultProps)
const emit = defineEmits<KMultiTabsEmits>()

const { groups, addTab, splitScreen, closeSplit } = useKMultiTabsLogic(props, emit)

const presetComponent = usePresetComponent('KMultiTabs', KMultiTabsDefault)

const templateProps = computed(() => ({
  groups: groups.value,
  addTab,
  splitScreen,
  closeSplit
}))

defineExpose({
  addTab,
  splitScreen,
  closeSplit
})
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
  template(v-for="(_, slot) in $slots" #[slot]="scope")
    slot(:name="slot" v-bind="scope")
</template>
