<script lang="ts" setup>
import { ref } from 'vue'
import KMultiTabs from './KMultiTabs.global.vue'
import { KMultiTabsDefaultProps, type KMultiTabsTab, type KMultiTabsEmits } from './KMultiTabs.logic'
import { warnDeprecatedOnce } from '../../utils/deprecation'

defineProps(KMultiTabsDefaultProps)
const emit = defineEmits<KMultiTabsEmits>()

warnDeprecatedOnce(
	'MultiTabs:component',
	'<MultiTabs> is deprecated and will be removed in a future release. Use <KMultiTabs> instead.'
)

const kMultiTabsRef = ref<InstanceType<typeof KMultiTabs> | null>(null)

defineExpose({
	addTab: (tab: KMultiTabsTab, groupId?: string) => kMultiTabsRef.value?.addTab?.(tab, groupId),
	splitScreen: (initialTab?: KMultiTabsTab) => kMultiTabsRef.value?.splitScreen?.(initialTab),
	closeSplit: (groupId: string) => kMultiTabsRef.value?.closeSplit?.(groupId)
})
</script>

<template lang="pug">
KMultiTabs(ref="kMultiTabsRef" v-bind="{ ...$props, ...$attrs }" @update:modelValue="emit('update:modelValue', $event)")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
