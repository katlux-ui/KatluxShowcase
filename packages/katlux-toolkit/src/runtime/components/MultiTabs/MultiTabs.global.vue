<script lang="ts" setup>
import { useMultiTabsLogic, MultiTabsDefaultProps } from './MultiTabs.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import MultiTabsDefault from '../../presets/default/components/MultiTabs/MultiTabs.vue'

const props = defineProps(MultiTabsDefaultProps)
const emit = defineEmits(['update:modelValue'])

const { groups, addTab, splitScreen, closeSplit } = useMultiTabsLogic(props, emit)

const presetComponent = usePresetComponent('MultiTabs', MultiTabsDefault)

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
