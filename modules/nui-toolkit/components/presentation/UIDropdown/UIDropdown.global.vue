<script lang="ts" setup>
import { useUIDropdownLogic, UIDropdownDefaultProps, type UIDropdownProps, type UIDropdownEmits } from './UIDropdown.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIDropdownDefault from '@nui/toolkit/templates/default/components/UIDropdown/UIDropdown.vue'

const props = defineProps(UIDropdownDefaultProps)
const emit = defineEmits<UIDropdownEmits>()

const { open, clickoutside } = useUIDropdownLogic(props as UIDropdownProps, emit)

const templateComponent = useTemplateComponent('UIDropdown', UIDropdownDefault)

const templateProps = computed(() => ({
	open: open.value,
	fullWidth: props.fullWidth,
	clickoutside
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
