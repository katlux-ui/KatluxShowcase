<script lang="ts" setup>
import { useUIDropdownLogic, KDropdownDefaultProps, type KDropdownProps, type KDropdownEmits } from './KDropdown.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KDropdownDefault from '@katlux/toolkit/presets/default/components/KDropdown/KDropdown.vue'

const props = defineProps(KDropdownDefaultProps)
const emit = defineEmits<KDropdownEmits>()

const { open, clickoutside } = useUIDropdownLogic(props as KDropdownProps, emit)

const presetComponent = usePresetComponent('KDropdown', KDropdownDefault)

const templateProps = computed(() => ({
	open: open.value,
	fullWidth: props.fullWidth,
	clickoutside
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
