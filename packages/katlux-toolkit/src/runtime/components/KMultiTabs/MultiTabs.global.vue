<script lang="ts" setup>
import { ref } from 'vue'
import KMultiTabs from './KMultiTabs.global.vue'
import { KMultiTabsDefaultProps } from './KMultiTabs.logic'
import { warnDeprecatedOnce } from '../../utils/deprecation'

defineProps(KMultiTabsDefaultProps)
const emit = defineEmits(['update:modelValue'])

warnDeprecatedOnce(
	'MultiTabs:component',
	'<MultiTabs> is deprecated and will be removed in a future release. Use <KMultiTabs> instead.'
)

const kMultiTabsRef = ref()

defineExpose({
	addTab: (...args: any[]) => kMultiTabsRef.value?.addTab?.(...args),
	splitScreen: (...args: any[]) => kMultiTabsRef.value?.splitScreen?.(...args),
	closeSplit: (...args: any[]) => kMultiTabsRef.value?.closeSplit?.(...args)
})
</script>

<template lang="pug">
KMultiTabs(ref="kMultiTabsRef" v-bind="{ ...$props, ...$attrs }" @update:modelValue="emit('update:modelValue', $event)")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
